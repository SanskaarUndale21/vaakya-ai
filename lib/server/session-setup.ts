import "server-only";
import { providerConfig } from "@/lib/adapters/config";
import { prisma } from "@/lib/db";
import type { Patient } from "@/lib/generated/prisma/client";
import { createEngine, type EngineContext } from "@/lib/session/engine";
import { buildSessionItems } from "@/lib/session/plan";
import { baselineAccuracy, correctCount } from "@/lib/stats";
import { parseLangs, type Lang } from "@/lib/types";
import { parseIds, toCatalogItem } from "./items";

/** Create a session row, pick its items from the plan and build the engine context. */
export async function createSession(patient: Patient, opts: { serverEngine: boolean }) {
  const patientId = patient.id;
  const plan = await prisma.plan.upsert({ where: { patientId }, update: {}, create: { patientId, itemIds: "[]" } });
  const catalog = (await prisma.item.findMany()).map(toCatalogItem);
  const items = buildSessionItems(
    {
      warmupEnabled: plan.warmupEnabled,
      namingCount: plan.namingCount,
      repetitionCount: plan.repetitionCount,
      completionCount: plan.completionCount,
      difficulty: plan.difficulty,
      itemIds: parseIds(plan.itemIds),
    },
    catalog,
    Date.now() % 2147483647,
  );

  const history = await prisma.session.findMany({
    where: { patientId, status: { in: ["completed", "ended_early"] } },
    orderBy: { startedAt: "desc" },
    take: 10,
    include: { attempts: true },
  });
  const lastCompleted = history.find((s) => s.status === "completed");
  const lang = patient.preferredLanguage as Lang;

  const ctx: EngineContext = {
    lang,
    knownLanguages: parseLangs(patient.knownLanguages),
    honorificName: patient.honorificName,
    firstName: patient.name.split(/\s+/)[0],
    callTime: patient.callTime,
    hintDelaySec: plan.hintDelaySec,
    maxHints: plan.maxHints,
    sessionMaxMinutes: plan.sessionMaxMinutes,
    previousCorrect: lastCompleted ? correctCount(lastCompleted.attempts) : null,
    baselineAccuracy: baselineAccuracy(history),
  };

  const session = await prisma.session.create({
    data: {
      patientId,
      status: "in_progress",
      language: lang,
      channel: opts.serverEngine ? "app" : "web",
      engineState: opts.serverEngine ? JSON.stringify(createEngine(ctx, items)) : null,
    },
  });
  const cfg = providerConfig();
  return {
    sessionId: session.id,
    items,
    ctx,
    providers: { stt: cfg.stt, tts: cfg.tts, mode: cfg.mode, notices: cfg.notices },
  };
}
