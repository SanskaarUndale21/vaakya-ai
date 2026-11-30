import { z } from "zod";
import { ApiError, handle, ok, parse, requireCallSession } from "@/lib/api";
import { prisma } from "@/lib/db";
import { saveAttempt, endSession, saveFlag } from "@/lib/server/persist";
import { runTurn } from "@/lib/server/turn";
import { demoUtterance } from "@/lib/session/demo";
import { correctCount, currentItem, step, type Action, type EngineEvent, type EngineState } from "@/lib/session/engine";
import type { Lang } from "@/lib/types";

const Fields = z.object({
  type: z.enum(["START", "SPEECH", "SILENCE_TIMEOUT", "USER_END_BUTTON", "DEMO"]),
  demoAction: z
    .enum(["correct_kn", "correct_hi", "partial", "related", "silent", "unclear", "caregiver", "medical", "emergency", "tired", "yes", "no"])
    .optional(),
  /** On-device speech recognition result (fallback when no audio is sent). */
  transcript: z.string().max(2000).optional(),
  confidence: z.coerce.number().min(0).max(1).optional(),
  latencyMs: z.coerce.number().int().min(0).max(120_000).optional(),
});

/** What the phone must do itself. Saving attempts, flags and the session end happens here on the server. */
type ClientAction =
  | { type: "speak"; text: string; lang: Lang }
  | { type: "show_item"; itemId: string | null; emoji: string | null; label: string | null; index: number; total: number }
  | { type: "listen"; timeoutSec: number }
  | { type: "show_red_flag" }
  | { type: "end_session"; status: string; endReason: string; correctCount: number };

/**
 * Server-driven session step (phone app; the same shape a phone-line
 * transport would use). The client sends one event, optionally with audio;
 * the server runs STT, intent and scoring, steps the same pure engine the web
 * uses, persists side effects and returns the client actions in order.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/events">) => {
  const { session } = await requireCallSession((await ctx.params).id);
  if (!session.engineState) throw new ApiError(409, "not_server_driven", "This session is run by the browser");

  let fields: Record<string, unknown>;
  let audio: File | null = null;
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData();
    fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
    const a = form.get("audio");
    audio = a instanceof File ? a : null;
  } else {
    fields = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  }
  const input = parse(Fields, fields);

  let state = JSON.parse(session.engineState) as EngineState;
  if (state.phase === "ENDED") throw new ApiError(409, "session_closed", "Session already ended");

  const patient = session.patient;
  const firstName = patient.name.split(/\s+/)[0];
  let event: EngineEvent;
  let heard: string | null = null;

  const speechEvent = async (transcript: string | undefined, confidence: number | undefined, file: File | null) => {
    const item = currentItem(state);
    const scoredItem = state.phase === "WARMUP" || state.phase === "EXERCISE" ? (item ?? null) : null;
    const r = await runTurn({ patient, item: scoredItem, transcript, confidence, audio: file });
    heard = r.transcript;
    return {
      type: "SPEECH_RESULT",
      transcript: r.transcript,
      confidence: r.sttError ? 0 : r.confidence,
      language: r.language,
      audioPath: r.audioPath ?? undefined,
      latencyMs: input.latencyMs,
      intent: r.intent,
      match: r.match ?? undefined,
    } as EngineEvent;
  };

  switch (input.type) {
    case "START":
      event = { type: "START" };
      break;
    case "SILENCE_TIMEOUT":
      event = { type: "SILENCE_TIMEOUT" };
      break;
    case "USER_END_BUTTON":
      event = { type: "USER_END_BUTTON" };
      break;
    case "DEMO": {
      if (!input.demoAction) throw new ApiError(400, "invalid_input", "demoAction required");
      const item = state.phase === "WARMUP" || state.phase === "EXERCISE" ? currentItem(state) : undefined;
      const utt = demoUtterance(input.demoAction, item, state.ctx.lang, firstName);
      if (utt.kind === "silence") {
        event = { type: "SILENCE_TIMEOUT" };
        heard = "(silence)";
      } else {
        event = await speechEvent(utt.transcript, utt.confidence, null);
      }
      break;
    }
    case "SPEECH":
      event = await speechEvent(input.transcript, input.confidence, audio);
      break;
  }

  const out = step(state, { ...event, now: Date.now() } as EngineEvent);
  state = out.state;

  const client: ClientAction[] = [];
  for (const a of out.actions as Action[]) {
    switch (a.type) {
      case "speak":
      case "listen":
      case "show_red_flag":
        client.push(a);
        break;
      case "show_item": {
        const it = a.itemId ? state.items.find((i) => i.id === a.itemId) : undefined;
        client.push({ ...a, emoji: it?.imageEmoji ?? null, label: it?.englishName ?? null });
        break;
      }
      case "save_attempt":
        await saveAttempt(session.id, a.attempt);
        break;
      case "raise_flag":
        await saveFlag(session.id, session.patientId, a.flag);
        break;
      case "end_session":
        await prisma.session.update({ where: { id: session.id }, data: { engineState: JSON.stringify(state) } });
        await endSession(session.id, session.patientId, a);
        client.push({ type: "end_session", status: a.status, endReason: a.endReason, correctCount: a.correctCount });
        break;
    }
  }
  if (state.phase !== "ENDED") {
    await prisma.session.update({ where: { id: session.id }, data: { engineState: JSON.stringify(state) } });
  }

  return ok({ actions: client, heard, phase: state.phase, correctCount: correctCount(state) });
});
