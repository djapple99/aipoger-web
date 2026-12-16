import { captionListUrl, captionTrackUrl, parseTimedTextTracks, parseTimedTextTranscript, preferredCaptionLang } from "@/lib/jury/captions";
import { lyricsAreReadable } from "@/lib/jury/lyrics";
import { extractVisibleSunoLyrics } from "@/lib/jury/suno-lyrics";

export type LyricSource = "submission" | "youtube" | "suno";
export type ResolvedLyrics = { source: LyricSource; text: string };

export async function resolveReadableLyrics(input: {
  lyrics: string | null;
  youtubeId: string | null;
  sunoUrl: string | null;
  sunoEnabled: boolean;
  fetchText: (url: string) => Promise<string | null>;
}): Promise<ResolvedLyrics | null> {
  if (lyricsAreReadable(input.lyrics)) return { source: "submission", text: input.lyrics!.trim() };
  if (input.youtubeId) {
    const list = await input.fetchText(captionListUrl(input.youtubeId));
    const lang = list ? preferredCaptionLang(parseTimedTextTracks(list)) : null;
    if (lang) {
      const transcript = await input.fetchText(captionTrackUrl(input.youtubeId, lang));
      const text = transcript ? parseTimedTextTranscript(transcript) : "";
      if (lyricsAreReadable(text)) return { source: "youtube", text };
    }
  }
  if (input.sunoEnabled && input.sunoUrl) {
    const html = await input.fetchText(input.sunoUrl);
    const text = html ? extractVisibleSunoLyrics(html) : null;
    if (text && lyricsAreReadable(text)) return { source: "suno", text };
  }
  return null;
}
