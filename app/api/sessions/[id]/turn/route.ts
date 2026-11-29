import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ApiError, handle, ok, parse, requireSession } from "@/lib/api";
import { AUDIO_DIR, providerConfig } from "@/lib/adapters/config";
import { getLLM } from "@/lib/adapters/llm";
import { getSTT } from "@/lib/adapters/stt";
import { prisma } from "@/lib/db";
import { detectIntent, type Intent } from "@/lib/intents";
import { acceptedSummary } from "@/lib/matching/score";
import { toCatalogItem } from "@/lib/server/items";
import { scoreForItem } from "@/lib/session/scoring";
import { parseLangs, type CompletionContent, type Lang, type MatchResult, type NamingContent } from "@/lib/types";

const Context = z.object({
  /** Absent during consent and fatigue questions: STT + intent only, no scoring. */
  itemId: z.string().min(1).max(60).optional(),
  hintLevel: z.coerce.number().int().min(0).max(3),
  mockTranscript: z.string().max(2000).optional(),
  mockConfidence: z.coerce.number().min(0).max(1).optional(),
  /** Transcript from the browser Web Speech API (lower quality fallback). */
  browserTranscript: z.string().max(2000).optional(),
});

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

/**
 * One patient turn: STT -> intent -> matching (+ LLM judge when undecided).
 * The Turn row itself is written with its attempt by /attempts, because only
 * the engine knows what the coach said and how the item ended.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/turn">) => {
  const { session } = await requireSession((await ctx.params).id);
  if (session.status !== "in_progress") throw new ApiError(409, "session_closed", "Session already ended");

  const form = await req.formData().catch(() => {
    throw new ApiError(400, "invalid_form", "Expected multipart form data");
  });
  const input = parse(Context, Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  const audio = form.get("audio");

  const row = input.itemId ? await prisma.item.findUnique({ where: { id: input.itemId } }) : null;
  if (input.itemId && !row) throw new ApiError(404, "item_not_found", "Unknown item");
  const item = row ? toCatalogItem(row) : null;
  const patient = session.patient;
  const known = parseLangs(patient.knownLanguages);
  const lang = patient.preferredLanguage as Lang;
  const cfg = providerConfig();

  let audioPath: string | null = null;
  let transcript = input.mockTranscript ?? input.browserTranscript ?? "";
  let confidence = input.mockConfidence;
  let language: string | undefined;
  let sttError = false;

  if (audio instanceof File && audio.size > 0) {
    if (audio.size > MAX_AUDIO_BYTES) throw new ApiError(413, "audio_too_large", "Recording too long");
    const buf = Buffer.from(await audio.arrayBuffer());
    if (patient.recordingConsent) {
      // Random file name: never patient names in paths or URLs (PRIVACY.md).
      const name = `${randomBytes(16).toString("hex")}.webm`;
      await mkdir(AUDIO_DIR, { recursive: true });
      await writeFile(path.join(AUDIO_DIR, name), buf);
      audioPath = name;
    }
    const stt = getSTT(cfg.stt);
    if (stt && input.mockTranscript === undefined) {
      try {
        const r = await stt.transcribe(buf, audio.type, lang, known);
        transcript = r.transcript;
        confidence = r.confidence;
        language = r.language;
      } catch (e) {
        sttError = true;
        console.warn("STT failed:", e instanceof Error ? e.message : "unknown");
      }
    }
  }

  if (sttError) {
    // Spec 15: STT failure is treated as an unclear turn.
    return ok({
      transcript: "",
      confidence: 0,
      intent: "answer" as Intent,
      match: { verdict: "unclear", score: 0, reason: "speech service did not respond", judgedBy: "rules" },
      audioPath,
      sttError: true,
    });
  }

  const llm = getLLM(cfg.llm);
  const rule = detectIntent(transcript);
  let intent: Intent = rule.intent;
  if (rule.needsLLM && cfg.llm !== "mock") intent = (await llm.classifyIntent(transcript)) ?? intent;

  let match: (MatchResult & { judgedBy: "rules" | "llm" }) | null = null;
  if (item && (intent === "answer" || intent === "caregiver_answering")) {
    const m = scoreForItem(item, transcript, { lang, knownLanguages: known, firstName: patient.name.split(/\s+/)[0], confidence });
    match = { ...m, judgedBy: "rules" };
    if (m.needsJudge && (item.type === "naming" || item.type === "completion") && cfg.llm !== "mock") {
      const verdict = await llm.judge({
        targetEnglish: item.englishName,
        acceptedSummary: acceptedSummary(item.content as NamingContent | CompletionContent),
        knownLanguages: known,
        transcript,
      });
      if (verdict) match = { ...m, verdict: verdict.verdict, reason: `LLM judge: ${verdict.reason}`, judgedBy: "llm" };
    }
  }

  return ok({ transcript, confidence, language, intent, match, audioPath, sttError: false });
});
