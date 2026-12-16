import { parseExternalMusic } from "@/lib/external-music";

export function trackLyricLinks(row: { youtube_url?: string | null; external_url?: string | null }) {
  const primary = parseExternalMusic(row.youtube_url) ?? parseExternalMusic(row.external_url);
  const external = parseExternalMusic(row.external_url);
  return {
    youtubeId: primary?.provider === "youtube" ? primary.mediaId : null,
    sunoUrl: external?.provider === "suno" ? external.url : null,
  };
}
