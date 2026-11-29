import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Intent } from "@/lib/intents";
import type { LlmProvider } from "./config";

/** Model named in the spec. Kept in one place so it is easy to change. */
export const LLM_MODEL = process.env.LLM_MODEL ?? "";
const JUDGE_TIMEOUT_MS = 3000;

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
  reason: z.string().max(120),
});
const IntentSchema = z.object({
  intent: z.enum(["stop", "tired", "repeat_request", "medical_question", "emergency", "caregiver_answering", "answer"]),
});

export class AnthropicLLM implements LanguageModel {
  readonly name = "anthropic" as const;
  private client = new Anthropic({ timeout: JUDGE_TIMEOUT_MS, maxRetries: 0 });

  private async json<T>(prompt: string, schema: z.ZodType<T>, jsonSchema: Record<string, unknown>): Promise<T | null> {
    try {
      const res = await this.client.beta.messages.create({
        model: LLM_MODEL,
        max_tokens: 256,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: jsonSchema } },
        messages: [{ role: "user", content: prompt }],
      });
      if (res.stop_reason === "refusal") return null;
      const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      const parsed = schema.safeParse(JSON.parse(text));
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
    return this.json(prompt, JudgeSchema, {
      type: "object",
      properties: {
        verdict: { type: "string", enum: ["correct", "partial", "incorrect"] },
        reason: { type: "string" },
      },
      required: ["verdict", "reason"],
      additionalProperties: false,
    });
  }

  async classifyIntent(text: string): Promise<Intent | null> {
    const prompt = [
      "Classify one utterance from a speech-therapy practice call with a stroke survivor (Indian languages, code-mixed).",
      "Intents: stop (wants to end), tired, repeat_request (did not understand), medical_question (asks about medicine, BP, sugar level, doctor),",
      "emergency (fall, chest pain, breathlessness, fainting, dizziness), caregiver_answering (someone else answers for the patient), answer (anything else).",
      `Utterance: "${text}"`,
      'Reply ONLY with JSON: {"intent": "..."}',
    ].join("\n");
    const out = await this.json(prompt, IntentSchema, {
      type: "object",
      properties: { intent: { type: "string", enum: IntentSchema.shape.intent.options } },
      required: ["intent"],
      additionalProperties: false,
    });
    return out?.intent ?? null;
  }
}

export function getLLM(provider: LlmProvider): LanguageModel {
  return provider === "anthropic" ? new AnthropicLLM() : new MockLLM();
}
