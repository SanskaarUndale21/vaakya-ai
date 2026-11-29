import { z } from "zod";
import { LANGS } from "./types";

const lang = z.enum(LANGS);

export const PatientInput = z
  .object({
    name: z.string().trim().min(2).max(80),
    honorificName: z.string().trim().min(1).max(80),
    age: z.coerce.number().int().min(18).max(110),
    knownLanguages: z.array(lang).min(1),
    preferredLanguage: lang,
    caregiverName: z.string().trim().max(80).optional().nullable(),
    caregiverPhone: z.string().trim().max(20).regex(/^[+\d\s-]*$/, "Digits, spaces, + and - only").optional().nullable(),
    callTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM"),
    notes: z.string().max(2000).optional().nullable(),
    recordingConsent: z.boolean(),
  })
  .refine((p) => p.knownLanguages.includes(p.preferredLanguage), {
    message: "Preferred language must be one of the known languages",
    path: ["preferredLanguage"],
  });
export type PatientInput = z.infer<typeof PatientInput>;

export const PlanInput = z.object({
  warmupEnabled: z.boolean(),
  namingCount: z.coerce.number().int().min(0).max(20),
  repetitionCount: z.coerce.number().int().min(0).max(10),
  completionCount: z.coerce.number().int().min(0).max(10),
  difficulty: z.coerce.number().int().min(1).max(3),
  itemIds: z.array(z.string()).max(60),
  hintDelaySec: z.coerce.number().int().min(4).max(30),
  maxHints: z.coerce.number().int().min(1).max(3),
  sessionMaxMinutes: z.coerce.number().int().min(3).max(30),
});
export type PlanInput = z.infer<typeof PlanInput>;

const verdict = z.enum(["correct", "partial", "incorrect", "unclear", "silence", "meta"]);

export const TurnRecordInput = z.object({
  hintLevel: z.number().int().min(0).max(3),
  aiSaid: z.string().max(2000),
  transcriptRaw: z.string().max(2000).nullable(),
  transcriptNorm: z.string().max(2000).nullable(),
  detectedLanguage: z.string().max(10).nullable(),
  sttConfidence: z.number().min(0).max(1).nullable(),
  matchScore: z.number().nullable(),
  matchedAnswer: z.string().max(200).nullable(),
  matchedLanguage: z.string().max(10).nullable(),
  verdict,
  judgedBy: z.enum(["rules", "llm", "none"]),
  intent: z.string().max(40).nullable(),
  audioPath: z.string().max(200).nullable(),
  responseLatencyMs: z.number().int().nullable(),
  reason: z.string().max(300).nullable().optional(),
});

export const AttemptInput = z.object({
  itemId: z.string().max(60),
  exerciseType: z.enum(["warmup", "naming", "repetition", "completion"]),
  hintLevelReached: z.number().int().min(0).max(3),
  finalScore: z.enum(["correct", "partial", "incorrect", "needs_review", "skipped"]),
  turns: z.array(TurnRecordInput).max(30),
});

export const FlagInput = z.object({
  type: z.enum(["red_flag", "medical_question", "caregiver_answering", "low_audio_quality"]),
  severity: z.enum(["high", "medium", "low"]),
  message: z.string().max(500),
  transcript: z.string().max(2000).optional(),
});

export const EndInput = z.object({
  status: z.enum(["completed", "ended_early", "missed", "red_flag"]),
  endReason: z.enum(["finished", "patient_tired", "patient_stop", "no_response", "red_flag", "error"]),
  activeSeconds: z.number().int().min(0).max(60 * 60 * 3),
});

export const OverrideInput = z.object({
  therapistScore: z.enum(["correct", "partial", "incorrect"]).nullable().optional(),
  therapistComment: z.string().max(1000).nullable().optional(),
});
