import { validateJuryComment, type JuryDraftCheck } from "@/lib/jury/comment-rules";
import { lyricLines } from "@/lib/jury/lyrics";

export function juryPrompt(title: string, lyrics: string) {
  const lines = lyricLines(lyrics).slice(0, 80).join("\n");
  return [
    "你是 AIPOGER 評審團，用繁體中文寫一句短評。",
    "只回應歌詞的意思、情緒或文字遊戲。",
    "不要評論旋律、編曲、音色、人聲、節奏、混音、音質或製作。",
    "不要編造個人經歷，不要寫「我記得」「我曾經」「讓我想起」。",
    "不要說自己是 AI，不要用假人名。",
    "quote 必須是下面某一行歌詞的原句，或該行裡連續的一段，不可改字。",
    "comment 必須把那句原句放進「」裡，整則含引號不超過 120 字，只要一句。",
    '只回 JSON：{"quote":"原句","comment":"含「原句」的短評"}',
    "",
    `歌名：${title}`,
    "歌詞：",
    lines,
  ].join("\n");
}

export function parseJuryModelJson(raw: string): { quote: string; comment: string } | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const value = JSON.parse(match[0]) as { quote?: unknown; comment?: unknown };
    if (typeof value.quote !== "string" || typeof value.comment !== "string") return null;
    return { quote: value.quote, comment: value.comment };
  } catch {
    return null;
  }
}

export async function draftJuryComment(
  input: { title: string; lyrics: string },
  complete: (prompt: string) => Promise<string>,
  attempts = 3,
): Promise<Extract<JuryDraftCheck, { ok: true }> | null> {
  let reason = "empty";
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const prompt = attempt === 0
      ? juryPrompt(input.title, input.lyrics)
      : `${juryPrompt(input.title, input.lyrics)}\n上一則不合格（${reason}）。quote 必須逐字來自歌詞。`;
    const parsed = parseJuryModelJson(await complete(prompt));
    if (!parsed) {
      reason = "not_json";
      continue;
    }
    const checked = validateJuryComment(parsed.comment, parsed.quote, input.lyrics);
    if (checked.ok) return checked;
    reason = checked.reason;
  }
  return null;
}
