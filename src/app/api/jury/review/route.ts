import { NextRequest, NextResponse } from "next/server";
import { requireJuryAdmin } from "@/lib/jury/auth";
import { validateJuryComment } from "@/lib/jury/comment-rules";
import { randomPublishAt } from "@/lib/jury/schedule";
import { nextTaipeiDate, taipeiParts } from "@/lib/jury/time";
import { verifyJuryToken } from "@/lib/jury/tokens";
import { readJuryConfig } from "@/lib/jury/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers });

function isDate(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export async function GET(request: NextRequest) {
  const auth = await requireJuryAdmin(request);
  if ("error" in auth && auth.error) return auth.error;
  const date = request.nextUrl.searchParams.get("date") ?? taipeiParts(new Date()).date;
  if (!isDate(date)) return json({ error: "Invalid date" }, 400);
  const result = await auth.admin
    .from("aipoger_jury_drafts")
    .select("id,track_id,song_title,song_url,cover_url,comment_text,quoted_line,status,batch_date,scheduled_publish_at")
    .eq("batch_date", date)
    .order("created_at", { ascending: true })
    .limit(15);
  if (result.error) return json({ error: result.error.message }, 500);
  const token = request.nextUrl.searchParams.get("token");
  const secret = readJuryConfig(process.env).tokenSecret;
  const focus = token && secret ? verifyJuryToken(token, secret) : null;
  return json({
    date,
    focus: focus && focus.date === date ? { id: focus.id, intent: focus.intent } : null,
    items: result.data ?? [],
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireJuryAdmin(request);
  if ("error" in auth && auth.error) return auth.error;
  const body = await request.json().catch(() => null) as {
    id?: unknown;
    action?: unknown;
    comment?: unknown;
  } | null;
  if (typeof body?.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return json({ error: "Invalid draft" }, 400);
  if (body.action !== "approve" && body.action !== "reject" && body.action !== "edit") return json({ error: "Invalid action" }, 400);

  const current = await auth.admin
    .from("aipoger_jury_drafts")
    .select("id,status,batch_date,lyrics_text,comment_text")
    .eq("id", body.id)
    .maybeSingle();
  if (current.error) return json({ error: current.error.message }, 500);
  if (!current.data) return json({ error: "Draft not found" }, 404);
  if (current.data.status === "published" || current.data.status === "expired") return json({ error: "Draft is closed" }, 409);

  const now = new Date();
  if (body.action === "reject") {
    const saved = await auth.admin.from("aipoger_jury_drafts").update({
      status: "rejected",
      scheduled_publish_at: null,
      updated_at: now.toISOString(),
    }).eq("id", body.id).select("id,status").single();
    if (saved.error) return json({ error: saved.error.message }, 500);
    return json({ item: saved.data });
  }

  if (body.action === "edit") {
    const nextComment = typeof body.comment === "string" ? body.comment : "";
    const marked = nextComment.match(/「([^」]{2,120})」/);
    const storedQuote = await auth.admin.from("aipoger_jury_drafts").select("quoted_line").eq("id", body.id).single();
    const quoted = marked?.[1] ?? storedQuote.data?.quoted_line;
    if (typeof quoted !== "string") return json({ error: "Draft not found" }, 404);
    const checked = validateJuryComment(nextComment, quoted, current.data.lyrics_text);
    if (!checked.ok) return json({ error: checked.reason }, 400);
    const saved = await auth.admin.from("aipoger_jury_drafts").update({
      comment_text: checked.comment,
      quoted_line: checked.quote,
      updated_at: now.toISOString(),
    }).eq("id", body.id).select("id,status,comment_text,quoted_line").single();
    if (saved.error) return json({ error: saved.error.message }, 500);
    return json({ item: saved.data });
  }

  const batchDate = String(current.data.batch_date).slice(0, 10);
  const when = randomPublishAt(batchDate, now) ?? randomPublishAt(nextTaipeiDate(batchDate), now);
  if (!when) return json({ error: "Publish window unavailable" }, 500);
  const saved = await auth.admin.from("aipoger_jury_drafts").update({
    status: "approved",
    scheduled_publish_at: when.toISOString(),
    updated_at: now.toISOString(),
  }).eq("id", body.id).neq("status", "published").select("id,status,scheduled_publish_at").single();
  if (saved.error) return json({ error: saved.error.message }, 500);
  return json({ item: saved.data });
}
