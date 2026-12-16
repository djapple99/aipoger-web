import { NextRequest, NextResponse } from "next/server";
import { digestAuthorized, juryService } from "@/lib/jury/auth";
import { JURY_DISPLAY_NAME } from "@/lib/jury/constants";
import { readJuryConfig } from "@/lib/jury/config";
import { taipeiParts } from "@/lib/jury/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  if (!digestAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const admin = juryService();
  if (!admin) return NextResponse.json({ error: "Missing Supabase service configuration" }, { status: 500, headers });
  const date = request.nextUrl.searchParams.get("date") ?? taipeiParts(new Date()).date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Invalid date" }, { status: 400, headers });
  const result = await admin
    .from("aipoger_jury_drafts")
    .select("id,song_title,song_url,cover_url,comment_text,status")
    .eq("batch_date", date)
    .order("created_at", { ascending: true })
    .limit(15);
  if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500, headers });
  const config = readJuryConfig(process.env);
  return NextResponse.json({
    date,
    identity: JURY_DISPLAY_NAME,
    pendingDecisions: [
      config.submissionWindow ? null : "AIPOGER_JURY_SUBMISSION_WINDOW",
      config.unapprovedRollover ? null : "AIPOGER_JURY_UNAPPROVED_ROLLOVER",
    ].filter(Boolean),
    items: (result.data ?? []).map((row) => ({
      id: row.id,
      title: row.song_title,
      url: row.song_url,
      cover: row.cover_url,
      comment: row.comment_text,
      status: row.status,
    })),
  }, { headers });
}
