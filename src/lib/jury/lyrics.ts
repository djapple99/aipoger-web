const SECTION_LINE = /^\s*\[[^\]\n]{0,40}\]\s*$/;
const LRC_STAMP = /\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g;

export function submissionNeedsLyrics(workKind: string | null | undefined) {
  return workKind !== "album";
}

/** 純音樂 waives the lyric field. Albums are not single-song submissions. */
export function submissionLyricsSatisfied(input: {
  workKind?: string | null;
  lyrics?: string | null;
  instrumental?: boolean;
}) {
  if (!submissionNeedsLyrics(input.workKind)) return true;
  if (input.instrumental) return true;
  return Boolean(input.lyrics && input.lyrics.trim());
}

export function lyricLines(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .replace(LRC_STAMP, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line && !SECTION_LINE.test(line))
    .filter((line) => /[A-Za-z0-9\u3400-\u9FFF]/.test(line));
}

export function lyricsAreReadable(raw: string | null | undefined) {
  return lyricLines(raw).length > 0;
}

function collapse(value: string) {
  return value.replace(/\s+/g, "");
}

/** The quote must be a real line (or a contiguous piece of one), not a paraphrase. */
export function quoteExistsInLyrics(quote: string, rawLyrics: string) {
  const needle = quote.trim();
  if (needle.length < 2) return false;
  const compactNeedle = collapse(needle);
  return lyricLines(rawLyrics).some((line) => line.includes(needle) || collapse(line).includes(compactNeedle));
}
