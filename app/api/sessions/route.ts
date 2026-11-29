import { z } from "zod";
import { handle, ok, parse, readJson, requirePatient } from "@/lib/api";
import { providerConfig } from "@/lib/adapters/config";
import { prisma } from "@/lib/db";
import { parseIds, toCatalogItem } from "@/lib/server/items";
import type { EngineContext } from "@/lib/session/engine";
import { buildSessionItems } from "@/lib/session/plan";
import { baselineAccuracy, correctCount } from "@/lib/stats";
import { parseLangs, type Lang } from "@/lib/types";

const Body = z.object({ patientId: z.string().min(1) });

/** Creates a session and returns the ordered item list plus everything the engine needs. */
export const POST = handle(async (req: Request) => {
  const { patientId } = parse(Body, await readJson(req));
  const { patient } = await requirePatient(patientId);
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
  const session = await prisma.session.create({ data: { patientId, status: "in_progress", language: lang } });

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

  const cfg = providerConfig();
  return ok({ sessionId: session.id, items, ctx, providers: { stt: cfg.stt, tts: cfg.tts, mode: cfg.mode, notices: cfg.notices } }, { status: 201 });
});
