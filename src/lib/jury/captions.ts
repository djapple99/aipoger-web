const TIMEDTEXT = "https://www.youtube.com/api/timedtext";
const LANG_ORDER = ["zh-Hant", "zh-TW", "zh-HK", "zh", "zh-Hans", "zh-CN", "en"];

export function captionListUrl(videoId: string) {
  return `${TIMEDTEXT}?type=list&v=${encodeURIComponent(videoId)}`;
}

export function captionTrackUrl(videoId: string, lang: string) {
  return `${TIMEDTEXT}?v=${encodeURIComponent(videoId)}&lang=${encodeURIComponent(lang)}`;
}

export function parseTimedTextTracks(xml: string) {
  return [...xml.matchAll(/\blang_code="([^"]+)"/g)].map((match) => match[1]);
}

export function preferredCaptionLang(codes: readonly string[]) {
  for (const want of LANG_ORDER) {
    const found = codes.find((code) => code.toLowerCase() === want.toLowerCase());
    if (found) return found;
  }
  return codes[0] ?? null;
}

function decodeXml(value: string) {
  return value
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function parseTimedTextTranscript(xml: string) {
  return [...xml.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
    .map((match) => decodeXml(match[1]).replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
