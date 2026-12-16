import { lyricLines } from "@/lib/jury/lyrics";

/**
 * Suno page lyrics stay off unless AIPOGER_JURY_SUNO_LYRICS=true.
 * Reading a public song page may conflict with Suno's terms of service.
 * This only accepts lyric text already present in the HTML a visitor would see.
 * It does not call private Suno APIs. If the page has no visible lyrics, skip the track.
 */
export function extractVisibleSunoLyrics(html: string): string | null {
  const block = html.match(/<(?:section|div|pre|article)\b[^>]{0,240}(?:id|class)="[^"]*lyric[^"]*"[^>]{0,240}>([\s\S]{0,8000}?)<\/(?:section|div|pre|article)>/i);
  const fromBlock = block ? block[1].replace(/<[^>]+>/g, " ") : "";
  if (lyricLines(fromBlock).length >= 2) return fromBlock;
  const json = html.match(/"lyrics"\s*:\s*"((?:\\.|[^"\\]){0,8000})"/);
  if (!json) return null;
  const decoded = json[1]
    .replace(/\\n/g, "\n")
    .replace(/\\"/g, "\"")
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\\\/g, "\\");
  return lyricLines(decoded).length >= 2 ? decoded : null;
}
