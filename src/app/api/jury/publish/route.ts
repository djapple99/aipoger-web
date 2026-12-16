import { NextRequest, NextResponse } from "next/server";
import { cronAuthorized, juryService } from "@/lib/jury/auth";
import { readJuryConfig } from "@/lib/jury/config";
import { JURY_DISPLAY_NAME } from "@/lib/jury/constants";
import { rolledBatchDate, unapprovedDisposition } from "@/lib/jury/rollover";
import { taipeiReached2200 } from "@/lib/jury/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers });

type DraftRow = {
  id: string;
  track_id: string;
  batch_date: string;
  comment_text: string;
  status: string;
};

function batchDate(value: string) {
  return value.slice(0, 10);
}

export async function GET(request: NextRequest) {
  return publishApproved(request);
}

export async function POST(request: NextRequest) {
  return publishApproved(request);
}

async function publishApproved(request: NextRequest) {
  if (!cronAuthorized(request)) return json({ error: "Unauthorized" }, 401);
  const config = readJuryConfig(process.env);
  if (!config.enabled) return json({ ok: true, skipped: "kill_switch" });
  const admin = juryService();
  if (!admin) return json({ error: "Missing Supabase service configuration" }, 500);

  const now = new Date();
  const due = await admin
    .from("aipoger_jury_drafts")
    .select("id,track_id,batch_date,comment_text,status")
    .eq("status", "approved")
    .lte("scheduled_publish_at", now.toISOString())
    .limit(15);
  if (due.error) return json({ error: due.error.message }, 500);

  const published: string[] = [];
  for (const draft of (due.data ?? []) as DraftRow[]) {
    const inserted = await admin.from("listen_bar_track_comments").insert({
      track_id: draft.track_id,
      user_id: null,
      display_name: JURY_DISPLAY_NAME,
      body: draft.comment_text,
      moderation_status: "visible",
      is_jury: true,
    }).select("id").single();
    if (inserted.error || !inserted.data) continue;
    const saved = await admin.from("aipoger_jury_drafts").update({
      status: "published",
      published_comment_id: inserted.data.id,
      published_at: now.toISOString(),
      updated_at: now.toISOString(),
    }).eq("id", draft.id).eq("status", "approved");
    if (saved.error) {
      await admin.from("listen_bar_track_comments").delete().eq("id", inserted.data.id);
      continue;
    }
    published.push(draft.id);
  }

  const waiting = await admin.from("aipoger_jury_drafts").select("id,batch_date").eq("status", "draft").limit(100);
  if (waiting.error) return json({ error: waiting.error.message, published }, 500);
  const reached = ((waiting.data ?? []) as { id: string; batch_date: string }[])
    .filter((row) => taipeiReached2200(now, batchDate(row.batch_date)));
  const disposition = unapprovedDisposition(now, reached[0] ? batchDate(reached[0].batch_date) : "1970-01-01", config.unapprovedRollover);
  let rolled = 0;
  let expired = 0;
  if (reached.length > 0 && disposition === "roll") {
    for (const row of reached) {
      const updated = await admin.from("aipoger_jury_drafts").update({
        batch_date: rolledBatchDate(batchDate(row.batch_date)),
        updated_at: now.toISOString(),
      }).eq("id", row.id).eq("status", "draft");
      if (!updated.error) rolled += 1;
    }
  } else if (reached.length > 0 && disposition === "expire") {
    const updated = await admin.from("aipoger_jury_drafts").update({
      status: "expired",
      updated_at: now.toISOString(),
    }).in("id", reached.map((row) => row.id)).eq("status", "draft");
    if (!updated.error) expired = reached.length;
  }

  return json({
    ok: true,
    published,
    unapproved: {
      reached: reached.length,
      rolled,
      expired,
      pendingDecision: reached.length > 0 && !config.unapprovedRollover,
    },
  });
}
