import "server-only";
import { ApiError } from "@/lib/api";
import { callingConfig } from "@/lib/adapters/config";
import { signValue } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { Patient } from "@/lib/generated/prisma/client";
import { endSession, saveFlag } from "@/lib/server/persist";
import { createSession } from "@/lib/server/session-setup";
import { toCatalogItem } from "@/lib/server/items";
import { agentVariables, analyzeCall, LANG_NAME, toE164India, type CallLine } from "@/lib/session/phone-call";
import { parseLangs, type Lang } from "@/lib/types";

export type CallData = {
  itemIds: string[];
  status: string;
  failureReason?: string | null;
  transcript?: CallLine[];
  variables?: Record<string, unknown> | null;
  webhook: boolean;
};

/**
 * Place a real practice call through a Sarvam Voice Agent (Instant Outbound API).
 * The caregiver's phone is dialled; the agent runs the exercises in the patient's language.
 */
export async function placePhoneCall(patient: Patient) {
  const cfg = callingConfig();
  if (!cfg.enabled) throw new ApiError(400, "calling_off", `Phone calls are off. Not set: ${cfg.missing.join(", ")}`);
  const phone = toE164India(patient.caregiverPhone);
  if (!phone) throw new ApiError(400, "no_phone", "Add a caregiver phone number to call.");

  const { sessionId, items, ctx } = await createSession(patient, { serverEngine: false });
  const plan = await prisma.plan.findUnique({ where: { patientId: patient.id } });
  const variables = agentVariables({
    honorificName: patient.honorificName,
    caregiverName: patient.caregiverName,
    lang: ctx.lang,
    known: ctx.knownLanguages,
    items,
    maxMinutes: plan?.sessionMaxMinutes ?? 12,
  });

  const token = signValue("call", sessionId);
  const webhook = cfg.publicBaseUrl
    ? { url: `${cfg.publicBaseUrl}/api/webhooks/sarvam-call?token=${token}`, metadata: { session_id: sessionId } }
    : undefined;

  const callData: CallData = { itemIds: items.map((i) => i.id), status: "dialing", webhook: Boolean(webhook) };
  await prisma.session.update({ where: { id: sessionId }, data: { channel: "phone", callData: JSON.stringify(callData) } });

  const res = await fetch(
    `https://apps.sarvam.ai/api/outbounds/v1/orgs/${encodeURIComponent(cfg.orgId)}/workspaces/${encodeURIComponent(cfg.workspaceId)}/outbounds`,
    {
      method: "POST",
      headers: { "X-API-Key": cfg.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        app_config: {
          app_id: cfg.appId,
          app_version: cfg.appVersion,
          connection_config: { connection_id: cfg.connectionId, agent_phone_number: cfg.agentPhone },
          agent_variables: variables,
          app_overrides: { initial_language_name: LANG_NAME[patient.preferredLanguage as Lang] ?? "Hindi" },
        },
        user_config: { user_phone_number: phone },
        ...(webhook ? { webhook_config: webhook } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    },
  ).catch(() => null);

  if (!res?.ok) {
    const failure = res ? `Sarvam ${res.status}` : "Sarvam not reachable";
    await prisma.session.update({
      where: { id: sessionId },
      data: { status: "ended_early", endReason: "error", endedAt: new Date(), callData: JSON.stringify({ ...callData, status: "failed", failureReason: failure }) },
    });
    throw new ApiError(502, "call_failed", `Could not place the call (${failure}).`);
  }
  const body = (await res.json().catch(() => ({}))) as { attempt_id?: string };
  await prisma.session.update({ where: { id: sessionId }, data: { callId: body.attempt_id ?? null } });
  return { sessionId, attemptId: body.attempt_id ?? null, webhook: Boolean(webhook) };
}

export type SarvamCallWebhook = {
  attempt_id?: string;
  status?: "connected" | "no_answer" | "busy" | "failed" | string;
  duration?: number | null;
  failure_reason?: string | null;
  final_agent_variables?: Record<string, unknown> | null;
  interaction_transcript?: { role?: string; en_text?: string; text?: string }[] | null;
  webhook_config?: { metadata?: Record<string, unknown> } | null;
};

/** Sarvam posts here when the call ends: save transcript, score items, raise safety flags. */
export async function finishPhoneCall(sessionId: string, p: SarvamCallWebhook) {
  const session = await prisma.session.findUnique({ where: { id: sessionId }, include: { patient: true } });
  if (!session || session.channel !== "phone") throw new ApiError(404, "not_found", "Call session not found");
  if (session.endedAt) return { duplicate: true };

  const prev = JSON.parse(session.callData ?? "{}") as Partial<CallData>;
  const lines: CallLine[] = (p.interaction_transcript ?? [])
    .map((t) => ({ role: t.role === "agent" ? ("agent" as const) : ("user" as const), text: (t.text ?? t.en_text ?? "").trim() }))
    .filter((l) => l.text);
  const callData: CallData = {
    itemIds: prev.itemIds ?? [],
    status: p.status ?? "unknown",
    failureReason: p.failure_reason ?? null,
    transcript: lines,
    variables: p.final_agent_variables ?? null,
    webhook: true,
  };
  await prisma.session.update({ where: { id: sessionId }, data: { callData: JSON.stringify(callData) } });

  if (p.status !== "connected") {
    await endSession(sessionId, session.patientId, { status: "missed", endReason: "no_response", activeSeconds: 0 });
    return { status: "missed" };
  }

  const patient = session.patient;
  const rows = await prisma.item.findMany({ where: { id: { in: callData.itemIds } } });
  const byId = new Map(rows.map((r) => [r.id, toCatalogItem(r)]));
  const items = callData.itemIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const { attempts, flags } = analyzeCall(lines, items, {
    lang: patient.preferredLanguage as Lang,
    knownLanguages: parseLangs(patient.knownLanguages),
    firstName: patient.name.split(/\s+/)[0],
  });

  for (const a of attempts) {
    await prisma.attempt.create({
      data: {
        sessionId,
        itemId: a.itemId,
        exerciseType: a.exerciseType,
        hintLevelReached: 0,
        finalScore: a.finalScore,
        turns: { create: [{ hintLevel: 0, judgedBy: "rules", ...a.turn }] },
      },
    });
  }
  for (const f of flags) await saveFlag(sessionId, patient.id, f);
  await endSession(sessionId, patient.id, {
    status: flags.some((f) => f.type === "red_flag") ? "red_flag" : "completed",
    endReason: flags.some((f) => f.type === "red_flag") ? "red_flag" : "finished",
    activeSeconds: Math.max(0, Math.round(p.duration ?? 0)),
  });
  return { status: "completed", attempts: attempts.length, flags: flags.length };
}
