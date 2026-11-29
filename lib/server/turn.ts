import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "@/lib/api";
import { AUDIO_DIR, providerConfig } from "@/lib/adapters/config";
import { getLLM } from "@/lib/adapters/llm";
import { getSTT } from "@/lib/adapters/stt";
import type { Patient } from "@/lib/generated/prisma/client";
import { detectIntent, type Intent } from "@/lib/intents";
import { acceptedSummary } from "@/lib/matching/score";
import { scoreForItem } from "@/lib/session/scoring";
import { parseLangs, type CatalogItem, type CompletionContent, type Lang, type MatchResult, type NamingContent } from "@/lib/types";

export const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

export type TurnResult = {
  transcript: string;
  confidence?: number;
  language?: string;
  intent: Intent;
  match: (MatchResult & { judgedBy: "rules" | "llm" }) | null;
  audioPath: string | null;
  sttError: boolean;
};

const AUDIO_EXT: Record<string, string> = { webm: "webm", ogg: "ogg", mp4: "m4a", m4a: "m4a", aac: "m4a", wav: "wav", mpeg: "mp3" };
export const AUDIO_MIME: Record<string, string> = { webm: "audio/webm", ogg: "audio/ogg", m4a: "audio/mp4", wav: "audio/wav", mp3: "audio/mpeg" };

function extFor(mime: string, filename?: string): string {
  const fromName = filename?.split(".").pop()?.toLowerCase();
  if (fromName && AUDIO_EXT[fromName]) return AUDIO_EXT[fromName];
  const hit = Object.keys(AUDIO_EXT).find((k) => mime.includes(k));
  return hit ? AUDIO_EXT[hit] : "webm";
}

/**
 * One patient turn: optional audio -> STT -> intent -> matching (+ LLM judge
 * when undecided). Shared by the browser /turn route and the server-driven
 * /events route used by the phone app.
 */
export async function runTurn(opts: {
  patient: Patient;
  item: CatalogItem | null;
  transcript?: string;
  confidence?: number;
  audio?: File | null;
}): Promise<TurnResult> {
  const { patient, item } = opts;
  const known = parseLangs(patient.knownLanguages);
  const lang = patient.preferredLanguage as Lang;
  const cfg = providerConfig();

  let audioPath: string | null = null;
  let transcript = opts.transcript ?? "";
  let confidence = opts.confidence;
  let language: string | undefined;

  if (opts.audio && opts.audio.size > 0) {
    if (opts.audio.size > MAX_AUDIO_BYTES) throw new ApiError(413, "audio_too_large", "Recording too long");
    const buf = Buffer.from(await opts.audio.arrayBuffer());
    const ext = extFor(opts.audio.type, opts.audio.name);
    if (patient.recordingConsent) {
      // Random file name: never patient names in paths or URLs (PRIVACY.md).
      const name = `${randomBytes(16).toString("hex")}.${ext}`;
      await mkdir(AUDIO_DIR, { recursive: true });
      await writeFile(path.join(AUDIO_DIR, name), buf);
      audioPath = name;
    }
    const stt = getSTT(cfg.stt);
    if (stt && opts.transcript === undefined) {
      try {
        const r = await stt.transcribe(buf, AUDIO_MIME[ext] ?? opts.audio.type, lang, known);
        transcript = r.transcript;
        confidence = r.confidence;
        language = r.language;
      } catch (e) {
        console.warn("STT failed:", e instanceof Error ? e.message : "unknown");
        // Spec 15: STT failure is treated as an unclear turn.
        return {
          transcript: "",
          confidence: 0,
          intent: "answer",
          match: { verdict: "unclear", score: 0, reason: "speech service did not respond", judgedBy: "rules" },
          audioPath,
          sttError: true,
        };
      }
    }
  }

  const llm = getLLM(cfg.llm);
  const rule = detectIntent(transcript);
  let intent: Intent = rule.intent;
  if (rule.needsLLM && cfg.llm !== "mock") intent = (await llm.classifyIntent(transcript)) ?? intent;

  let match: TurnResult["match"] = null;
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
  return { transcript, confidence, language, intent, match, audioPath, sttError: false };
}
