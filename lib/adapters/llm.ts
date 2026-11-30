import "server-only";
import { z } from "zod";
import type { Intent } from "@/lib/intents";
import type { LlmProvider } from "./config";

const SARVAM_LLM_MODEL = process.env.SARVAM_LLM_MODEL?.trim() || "sarvam-105b";
const JUDGE_TIMEOUT_MS = 5000;

export type JudgeInput = {
  targetEnglish: string;
  acceptedSummary: string;
  knownLanguages: string[];
  transcript: string;
};
export type JudgeOutput = { verdict: "correct" | "partial" | "incorrect"; reason: string };

/**
 * The LLM only judges undecided answers and classifies odd utterances.
 * It never writes anything the patient hears (spec 3, 9.4).
 */
export interface LanguageModel {
  readonly name: LlmProvider;
  judge(input: JudgeInput): Promise<JudgeOutput | null>;
  classifyIntent(text: string): Promise<Intent | null>;
}

export class MockLLM implements LanguageModel {
  readonly name = "mock" as const;
  async judge(): Promise<null> {
    return null;
  }
  async classifyIntent(): Promise<null> {
    return null;
  }
}

const JudgeSchema = z.object({
  verdict: z.enum(["correct", "partial", "incorrect"]),
  reason: z.string().max(200),
});
const IntentSchema = z.object({
  intent: z.enum(["stop", "tired", "repeat_request", "medical_question", "emergency", "caregiver_answering", "answer"]),
});

/** Pull the first {...} block out of a reply, in case the model wraps JSON in prose or code fences. */
function firstJson(text: string): unknown {
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  return s >= 0 && e > s ? JSON.parse(text.slice(s, e + 1)) : null;
}

/** Sarvam chat completions (Indic-first model), JSON mode, reasoning off for latency. */
export class SarvamLLM implements LanguageModel {
  readonly name = "sarvam" as const;

  private async json<T>(prompt: string, schema: z.ZodType<T>): Promise<T | null> {
    try {
      const key = process.env.SARVAM_API_KEY ?? "";
      const res = await fetch("https://api.sarvam.ai/v1/chat/completions", {
        method: "POST",
        headers: { "api-subscription-key": key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: SARVAM_LLM_MODEL,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
          max_tokens: 200,
          reasoning_effort: null,
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(JUDGE_TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
      const parsed = schema.safeParse(firstJson(body.choices?.[0]?.message?.content ?? ""));
      return parsed.success ? parsed.data : null;
    } catch {
      return null; // timeout, network, bad JSON: caller keeps the rules verdict
    }
  }

  async judge(input: JudgeInput): Promise<JudgeOutput | null> {
    const prompt = [
      "You are scoring one answer in a speech-therapy naming exercise for a person with aphasia.",
      `Target object: "${input.targetEnglish}". Accepted answers: ${input.acceptedSummary}.`,
      `Patient's known languages: ${input.knownLanguages.join(", ")}.`,
      `Patient's transcribed answer: "${input.transcript}".`,
      "Decide if the answer is:",
      '- "correct": names the object in any of these languages, even with small sound errors,',
      '- "partial": describes the object, names a closely related object, or is a recognisable attempt,',
      '- "incorrect": unrelated or no attempt.',
      'Reply ONLY with JSON: {"verdict": "...", "reason": "<max 12 words>"}',
    ].join("\n");
    return this.json(prompt, JudgeSchema);
  }

  async classifyIntent(text: string): Promise<Intent | null> {
    const prompt = [
      "Classify one utterance from a speech-therapy practice call with a stroke survivor (Indian languages, code-mixed).",
      "Intents: stop (wants to end), tired, repeat_request (did not understand), medical_question (asks about medicine, BP, sugar level, doctor),",
      "emergency (fall, chest pain, breathlessness, fainting, dizziness), caregiver_answering (someone else answers for the patient), answer (anything else).",
      `Utterance: "${text}"`,
      'Reply ONLY with JSON: {"intent": "..."}',
    ].join("\n");
    return (await this.json(prompt, IntentSchema))?.intent ?? null;
  }
}

export function getLLM(provider: LlmProvider): LanguageModel {
  return provider === "sarvam" ? new SarvamLLM() : new MockLLM();
}
