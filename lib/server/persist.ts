import "server-only";
import { prisma } from "@/lib/db";
import type { z } from "zod";
import type { EndReason, FlagRecord, SessionStatus } from "@/lib/session/engine";
import type { AttemptInput } from "@/lib/validation";
import { accuracy, baselineAccuracy } from "@/lib/stats";

/** Accepts the engine's AttemptRecord or the validated browser payload (same shape). */
export async function saveAttempt(sessionId: string, a: z.infer<typeof AttemptInput>) {
  return prisma.attempt.create({
    data: {
      sessionId,
      itemId: a.itemId,
      exerciseType: a.exerciseType,
      hintLevelReached: a.hintLevelReached,
      finalScore: a.finalScore,
      turns: {
        // `reason` is engine-side detail with no column.
        create: a.turns.map((t) => {
          const { reason, ...row } = t;
          void reason;
          return row;
        }),
      },
    },
  });
}

export async function saveFlag(sessionId: string, patientId: string, f: FlagRecord) {
  const flag = await prisma.flag.create({ data: { ...f, patientId, sessionId } });
  // Mark the session straight away: if the client dies before the end call, the red flag must still stick.
  if (f.type === "red_flag") {
    await prisma.session.update({ where: { id: sessionId }, data: { status: "red_flag", endReason: "red_flag" } });
  }
  return flag;
}

export async function endSession(sessionId: string, patientId: string, e: { status: SessionStatus; endReason: EndReason; activeSeconds: number }) {
  const current = await prisma.session.findUniqueOrThrow({ where: { id: sessionId }, select: { status: true } });
  // A red flag is never downgraded by a later end call.
  const status = current.status === "red_flag" ? "red_flag" : e.status;
  await prisma.session.update({
    where: { id: sessionId },
    data: { status, endReason: status === "red_flag" ? "red_flag" : e.endReason, activeSeconds: e.activeSeconds, endedAt: new Date() },
  });
  await trendFlags(patientId, sessionId, status);
}

/** Slow-moving signals for the therapist: repeated missed calls and a big accuracy drop. */
async function trendFlags(patientId: string, sessionId: string, status: string) {
  const recent = await prisma.session.findMany({
    where: { patientId, status: { not: "in_progress" } },
    orderBy: { startedAt: "desc" },
    take: 6,
    include: { attempts: true },
  });
  const open = (type: string) => prisma.flag.findFirst({ where: { patientId, type, resolved: false } });

  if (status === "missed" && recent.length >= 2 && recent[1].status === "missed" && !(await open("missed_streak"))) {
    await prisma.flag.create({
      data: { patientId, sessionId, type: "missed_streak", severity: "medium", message: "Two practice calls in a row were missed. Consider calling the caregiver." },
    });
  }
  if (status === "completed") {
    const acc = accuracy(recent[0]?.attempts ?? []);
    const base = baselineAccuracy(recent.slice(1));
    if (acc !== null && base !== null && base - acc >= 0.25 && !(await open("accuracy_drop"))) {
      await prisma.flag.create({
        data: {
          patientId, sessionId, type: "accuracy_drop", severity: "low",
          message: `Accuracy ${Math.round(acc * 100)}% vs usual ${Math.round(base * 100)}%. Check for illness, fatigue or a too-hard plan.`,
        },
      });
    }
  }
}
