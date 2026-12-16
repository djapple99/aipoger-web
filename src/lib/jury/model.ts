import { generateText, type LanguageModel } from "ai";

/** Model id comes from AIPOGER_JURY_MODEL, for example openai/gpt-4.1-mini. No key is stored here. */
export async function completeJuryPrompt(prompt: string, modelId: string) {
  const { text } = await generateText({
    model: modelId as LanguageModel,
    prompt,
    maxOutputTokens: 220,
    temperature: 0.4,
  });
  return text.trim();
}
