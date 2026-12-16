import assert from "node:assert/strict";
import test from "node:test";
import { loadTs } from "./helpers/choice-runtime.mjs";

const { validateJuryComment } = loadTs("src/lib/jury/comment-rules.ts");
const { readJuryConfig } = loadTs("src/lib/jury/config.ts");
const { juryDigestHtml } = loadTs("src/lib/jury/email.ts");
const { draftJuryComment } = loadTs("src/lib/jury/generate.ts");
const { createResendMailer } = loadTs("src/lib/jury/mailer.ts");
const { lyricsAreReadable, submissionLyricsSatisfied } = loadTs("src/lib/jury/lyrics.ts");
const { resolveReadableLyrics } = loadTs("src/lib/jury/resolve-lyrics.ts");
const { unapprovedDisposition } = loadTs("src/lib/jury/rollover.ts");
const { randomPublishAt } = loadTs("src/lib/jury/schedule.ts");
const { selectJuryCandidates } = loadTs("src/lib/jury/selection.ts");
const { extractVisibleSunoLyrics } = loadTs("src/lib/jury/suno-lyrics.ts");
const { parseTimedTextTranscript, parseTimedTextTracks, preferredCaptionLang } = loadTs("src/lib/jury/captions.ts");
const { juryReviewUrl, signJuryToken, verifyJuryToken } = loadTs("src/lib/jury/tokens.ts");

const lyrics = "雨停在門口\n我還把燈留著";
const now = new Date("2026-12-16T12:00:00.000Z");

test("lyrics are required unless the track is instrumental or an album", () => {
  assert.equal(submissionLyricsSatisfied({ workKind: "single", lyrics: "" }), false);
  assert.equal(submissionLyricsSatisfied({ workKind: "single", lyrics: "  雨  " }), true);
  assert.equal(submissionLyricsSatisfied({ workKind: "single", lyrics: "", instrumental: true }), true);
  assert.equal(submissionLyricsSatisfied({ workKind: "album", lyrics: "" }), true);
  assert.equal(lyricsAreReadable("[00:12.00][Verse]\n雨停在門口"), true);
  assert.equal(lyricsAreReadable("[Instrumental]"), false);
});

test("daily pool follows the undecided window flag and skips instrumentals", () => {
  const tracks = [
    { id: "today", createdAt: "2026-12-16T01:00:00.000Z", instrumental: false, alreadyReviewed: false },
    { id: "yesterday", createdAt: "2026-12-15T10:00:00.000Z", instrumental: false, alreadyReviewed: false },
    { id: "older", createdAt: "2026-12-10T10:00:00.000Z", instrumental: false, alreadyReviewed: false },
    { id: "instrumental", createdAt: "2026-12-15T11:00:00.000Z", instrumental: true, alreadyReviewed: false },
    { id: "seen", createdAt: "2026-12-15T12:00:00.000Z", instrumental: false, alreadyReviewed: true },
    { id: "album", createdAt: "2026-12-15T13:00:00.000Z", instrumental: false, alreadyReviewed: false, workKind: "album" },
  ];
  assert.deepEqual(selectJuryCandidates(tracks, now, "before_today").map((row) => row.id), ["yesterday", "older"]);
  assert.deepEqual(selectJuryCandidates(tracks, now, "include_today").map((row) => row.id), ["today", "yesterday", "older"]);
  assert.equal(readJuryConfig({}).submissionWindow, null);
  assert.equal(readJuryConfig({}).unapprovedRollover, null);
  assert.equal(readJuryConfig({ AIPOGER_JURY_ENABLED: "true" }).enabled, true);
  assert.equal(readJuryConfig({ AIPOGER_JURY_ENABLED: "false" }).enabled, false);
  assert.equal(readJuryConfig({ AIPOGER_JURY_SUNO_LYRICS: "true" }).sunoLyricsEnabled, true);
});

test("a comment must quote the lyric and stay off sound and personal stories", () => {
  const good = validateJuryComment("「雨停在門口」，像把沒說完的話留在門邊。", "雨停在門口", lyrics);
  assert.equal(good.ok, true);
  assert.equal(validateJuryComment("這句旋律真好聽。", "雨停在門口", lyrics).ok, false);
  assert.equal(validateJuryComment("「雨停在門口」，我曾經也在那裡等。", "雨停在門口", lyrics).reason, "personal_experience:我曾經");
  const quotedMusic = validateJuryComment("「旋律停在門口」，字還是溫的。", "旋律停在門口", "旋律停在門口");
  assert.equal(quotedMusic.ok, true);
  assert.equal(validateJuryComment("「不在歌詞裡」", "不在歌詞裡", lyrics).reason, "quote_not_in_lyrics");
});

test("generation keeps only a validated quote", async () => {
  let calls = 0;
  const draft = await draftJuryComment({ title: "門口", lyrics }, async () => {
    calls += 1;
    return calls === 1
      ? JSON.stringify({ quote: "我編的", comment: "「我編的」，這段編曲很乾淨。" })
      : JSON.stringify({ quote: "雨停在門口", comment: "「雨停在門口」，像一個人還沒走進去。" });
  });
  assert.equal(calls, 2);
  assert.equal(draft?.quote, "雨停在門口");
});

test("captions and suno text are read only when they are actually visible", async () => {
  const xml = `<transcript_list><track lang_code="en"/><track lang_code="zh-Hant"/></transcript_list>`;
  assert.equal(preferredCaptionLang(parseTimedTextTracks(xml)), "zh-Hant");
  assert.equal(parseTimedTextTranscript(`<transcript><text>雨停在門口</text><text>我還把燈留著</text></transcript>`).includes("雨停在門口"), true);
  const calls = [];
  const blocked = await resolveReadableLyrics({
    lyrics: "",
    youtubeId: null,
    sunoUrl: "https://suno.com/song/11111111-1111-4111-8111-111111111111",
    sunoEnabled: false,
    fetchText: async (url) => { calls.push(url); return "<div class=\"lyrics\">雨停在門口\n我還把燈留著</div>"; },
  });
  assert.equal(blocked, null);
  assert.equal(calls.length, 0);
  const html = `<div class="lyrics">雨停在門口\n我還把燈留著</div>`;
  assert.ok(extractVisibleSunoLyrics(html)?.includes("雨停在門口"));
  const opened = await resolveReadableLyrics({
    lyrics: "雨停在門口",
    youtubeId: "abcdefghijk",
    sunoUrl: "https://suno.com/song/11111111-1111-4111-8111-111111111111",
    sunoEnabled: true,
    fetchText: async () => { throw new Error("should use the submission field first"); },
  });
  assert.equal(opened?.source, "submission");
});

test("email links open the review page and the provider stays behind env", async () => {
  const token = signJuryToken({ id: "11111111-1111-4111-8111-111111111111", date: "2026-12-16", intent: "approve" }, "secret", now.getTime());
  const approveUrl = juryReviewUrl("https://aipoger.com", { id: "11111111-1111-4111-8111-111111111111", date: "2026-12-16", intent: "approve", token });
  assert.match(approveUrl, /\/admin\/jury\?/);
  assert.equal(approveUrl.includes("/api/jury/publish"), false);
  assert.equal(verifyJuryToken(token, "secret", now.getTime())?.intent, "approve");
  assert.equal(verifyJuryToken(`${token}x`, "secret", now.getTime()), null);
  assert.equal(verifyJuryToken(token, "secret", now.getTime() + 31 * 60 * 60 * 1000), null);
  const html = juryDigestHtml({
    date: "2026-12-16",
    items: [{ title: "門口", comment: "「雨停在門口」，燈還亮著。", songUrl: "https://aipoger.com/works/1", coverUrl: "https://cdn.example/cover.jpg", approveUrl, editUrl: approveUrl }],
  });
  assert.match(html, /OK 發/);
  assert.match(html, /cover\.jpg/);
  assert.equal(html.includes("/api/jury/publish"), false);
  let body = "";
  const mailer = createResendMailer({
    apiKey: "re_test",
    fetchImpl: async (url, init) => {
      assert.equal(url, "https://api.resend.com/emails");
      assert.equal(init.headers.Authorization, "Bearer re_test");
      body = init.body;
      return { ok: true, status: 200, json: async () => ({ id: "mail_1" }) };
    },
  });
  const sent = await mailer.send({ to: "owner@example.test", from: "AIPOGER <news@example.test>", subject: "digest", html });
  assert.equal(sent.id, "mail_1");
  assert.equal(JSON.parse(body).to[0], "owner@example.test");
  assert.equal(body.includes("re_test"), false);
});

test("publish time stays inside 21:00-22:00 and unapproved rows wait for a decision", () => {
  const early = randomPublishAt("2026-12-16", new Date("2026-12-16T12:30:00.000Z"), () => 0);
  assert.equal(early?.toISOString(), "2026-12-16T13:00:00.000Z");
  const late = randomPublishAt("2026-12-16", new Date("2026-12-16T13:40:00.000Z"), () => 0);
  assert.equal(late?.toISOString(), "2026-12-16T13:40:00.000Z");
  assert.equal(randomPublishAt("2026-12-16", new Date("2026-12-16T14:05:00.000Z")), null);
  const evening = new Date("2026-12-16T14:00:00.000Z");
  assert.equal(unapprovedDisposition(evening, "2026-12-16", null), "leave");
  assert.equal(unapprovedDisposition(evening, "2026-12-16", "roll"), "roll");
  assert.equal(unapprovedDisposition(evening, "2026-12-16", "expire"), "expire");
  assert.equal(unapprovedDisposition(new Date("2026-12-16T12:00:00.000Z"), "2026-12-16", "roll"), "leave");
});
