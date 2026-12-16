import { NextRequest, NextResponse } from "next/server";
import { LISTEN_BAR_COVER_BUCKET } from "@/lib/listen-bar";
import { cronAuthorized, juryService } from "@/lib/jury/auth";
import { readJuryConfig } from "@/lib/jury/config";
import { juryDigestHtml, juryDigestSubject } from "@/lib/jury/email";
import { draftJuryComment } from "@/lib/jury/generate";
import { createResendMailer } from "@/lib/jury/mailer";
import { completeJuryPrompt } from "@/lib/jury/model";
import { resolveReadableLyrics } from "@/lib/jury/resolve-lyrics";
import { selectJuryCandidates, submissionCutoff } from "@/lib/jury/selection";
import { trackLyricLinks } from "@/lib/jury/track-media";
import { taipeiParts } from "@/lib/jury/time";
import { juryReviewUrl, signJuryToken } from "@/lib/jury/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type TrackRow = {
  id: string;
  title: string | null;
  lyrics: string | null;
  is_instrumental: boolean | null;
  youtube_url: string | null;
  external_url: string | null;
  cover_path: string | null;
  created_at: string;
  work_kind: string | null;
};

const headers = { "Cache-Control": "no-store" };
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers });

async function fetchText(url: string) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "AIPOGER-Jury/1.0" },
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

function coverUrl(admin: NonNullable<ReturnType<typeof juryService>>, path: string | null) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return admin.storage.from(LISTEN_BAR_COVER_BUCKET).getPublicUrl(path).data.publicUrl || null;
}

export async function GET(request: NextRequest) {
  return selectDailyDrafts(request);
}

export async function POST(request: NextRequest) {
  return selectDailyDrafts(request);
}

async function selectDailyDrafts(request: NextRequest) {
  if (!cronAuthorized(request)) return json({ error: "Unauthorized" }, 401);
  const config = readJuryConfig(process.env);
  if (!config.enabled) return json({ ok: true, skipped: "kill_switch" });
  if (!config.submissionWindow) return json({ ok: false, pendingDecision: "AIPOGER_JURY_SUBMISSION_WINDOW" }, 409);
  const admin = juryService();
  if (!admin) return json({ error: "Missing Supabase service configuration" }, 500);
  if (!config.model) return json({ error: "AIPOGER_JURY_MODEL is not set" }, 500);

  const now = new Date();
  const batchDate = taipeiParts(now).date;
  const cutoff = submissionCutoff(now, config.submissionWindow);
  const filtered = admin
    .from("listen_bar_tracks")
    .select("id,title,lyrics,is_instrumental,youtube_url,external_url,cover_path,created_at,work_kind")
    .eq("source", "community")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(80);
  const tracks = await (cutoff.inclusive
    ? filtered.lte("created_at", cutoff.instant.toISOString())
    : filtered.lt("created_at", cutoff.instant.toISOString()));
  if (tracks.error) return json({ error: tracks.error.message }, 500);
  const rows = (tracks.data ?? []) as TrackRow[];
  const ids = rows.map((row) => row.id);
  const reviewed = new Set<string>();
  if (ids.length > 0) {
    const existing = await admin.from("aipoger_jury_drafts").select("track_id").in("track_id", ids);
    if (existing.error) return json({ error: existing.error.message }, 500);
    for (const row of existing.data ?? []) reviewed.add(String(row.track_id));
  }

  const ranked = selectJuryCandidates(rows.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    instrumental: row.is_instrumental === true,
    alreadyReviewed: reviewed.has(row.id),
    workKind: row.work_kind,
  })), now, config.submissionWindow, 80);

  const drafts: { id: string; title: string; comment: string; songUrl: string; coverUrl: string | null }[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const candidate of ranked) {
    if (drafts.length >= config.dailyLimit) break;
    const row = rows.find((item) => item.id === candidate.id);
    if (!row) continue;
    const links = trackLyricLinks(row);
    const lyrics = await resolveReadableLyrics({
      lyrics: row.lyrics,
      youtubeId: links.youtubeId,
      sunoUrl: links.sunoUrl,
      sunoEnabled: config.sunoLyricsEnabled,
      fetchText,
    });
    if (!lyrics) {
      skipped.push({ id: row.id, reason: "unreadable_lyrics" });
      continue;
    }
    const drafted = await draftJuryComment(
      { title: row.title?.trim() || "未命名", lyrics: lyrics.text },
      (prompt) => completeJuryPrompt(prompt, config.model!),
    );
    if (!drafted) {
      skipped.push({ id: row.id, reason: "comment_rejected" });
      continue;
    }
    const songUrl = `${config.siteUrl}/works/${row.id}`;
    const inserted = await admin.from("aipoger_jury_drafts").insert({
      track_id: row.id,
      batch_date: batchDate,
      status: "draft",
      lyrics_source: lyrics.source,
      lyrics_text: lyrics.text.slice(0, 12000),
      quoted_line: drafted.quote,
      comment_text: drafted.comment,
      song_title: (row.title?.trim() || "未命名").slice(0, 160),
      song_url: songUrl,
      cover_url: coverUrl(admin, row.cover_path),
    }).select("id,song_title,comment_text,song_url,cover_url").single();
    if (inserted.error || !inserted.data) {
      skipped.push({ id: row.id, reason: "draft_not_saved" });
      continue;
    }
    drafts.push({
      id: inserted.data.id,
      title: inserted.data.song_title,
      comment: inserted.data.comment_text,
      songUrl: inserted.data.song_url,
      coverUrl: inserted.data.cover_url,
    });
  }

  let email: { id: string | null } | { error: string } = { error: "email_not_configured" };
  if (config.digestEmail && config.emailFrom && config.resendApiKey && config.tokenSecret) {
    try {
      const sent = await createResendMailer({ apiKey: config.resendApiKey }).send({
        to: config.digestEmail,
        from: config.emailFrom,
        subject: juryDigestSubject(batchDate, drafts.length),
        html: juryDigestHtml({
          date: batchDate,
          items: drafts.map((item) => ({
            title: item.title,
            comment: item.comment,
            songUrl: item.songUrl,
            coverUrl: item.coverUrl,
            approveUrl: juryReviewUrl(config.siteUrl, {
              id: item.id,
              date: batchDate,
              intent: "approve",
              token: signJuryToken({ id: item.id, date: batchDate, intent: "approve" }, config.tokenSecret!, now.getTime()),
            }),
            editUrl: juryReviewUrl(config.siteUrl, {
              id: item.id,
              date: batchDate,
              intent: "edit",
              token: signJuryToken({ id: item.id, date: batchDate, intent: "edit" }, config.tokenSecret!, now.getTime()),
            }),
          })),
        }),
      });
      email = sent;
    } catch (error) {
      email = { error: error instanceof Error ? error.message : "email_failed" };
    }
  }

  return json({
    ok: true,
    date: batchDate,
    window: config.submissionWindow,
    sunoLyricsEnabled: config.sunoLyricsEnabled,
    drafted: drafts.length,
    skipped,
    email,
  });
}
