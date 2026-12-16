import { JURY_COMMENT_MAX, MUSIC_QUALITY_WORDS, PERSONAL_EXPERIENCE_PATTERNS } from "@/lib/jury/constants";
import { quoteExistsInLyrics } from "@/lib/jury/lyrics";

export type JuryDraftCheck = { ok: true; comment: string; quote: string } | { ok: false; reason: string };

export function textOutsideQuote(comment: string, quote: string) {
  const index = comment.indexOf(quote);
  if (index < 0) return comment;
  return `${comment.slice(0, index)} ${comment.slice(index + quote.length)}`;
}

export function findMusicQualityWord(text: string) {
  const folded = text.toLowerCase();
  return MUSIC_QUALITY_WORDS.find((word) => folded.includes(word.toLowerCase())) ?? null;
}

export function findPersonalExperience(text: string) {
  return PERSONAL_EXPERIENCE_PATTERNS.find((phrase) => text.includes(phrase)) ?? null;
}

export function validateJuryComment(commentRaw: string, quoteRaw: string, lyrics: string): JuryDraftCheck {
  const comment = commentRaw.replace(/\s+/g, " ").trim();
  const quote = quoteRaw.replace(/\s+/g, " ").trim();
  if (!comment || !quote) return { ok: false, reason: "empty" };
  if (comment.length > JURY_COMMENT_MAX) return { ok: false, reason: "too_long" };
  if (!quoteExistsInLyrics(quote, lyrics)) return { ok: false, reason: "quote_not_in_lyrics" };
  if (!comment.includes(quote)) return { ok: false, reason: "quote_not_in_comment" };
  const outside = textOutsideQuote(comment, quote);
  const musicWord = findMusicQualityWord(outside);
  if (musicWord) return { ok: false, reason: `music_quality:${musicWord}` };
  const personal = findPersonalExperience(outside);
  if (personal) return { ok: false, reason: `personal_experience:${personal}` };
  if (/AI|人工智慧|機器人|模型生成/.test(outside)) return { ok: false, reason: "ai_label" };
  return { ok: true, comment, quote };
}
