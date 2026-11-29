import { handle, ok, parse, readJson, requireSession } from "@/lib/api";
import { prisma } from "@/lib/db";
import { accuracy, baselineAccuracy } from "@/lib/stats";
import { EndInput } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/end">) => {
  const { session } = await requireSession((await ctx.params).id);
  const e = parse(EndInput, await readJson(req));
  // A red flag is never downgraded by a later end call.
  const status = session.status === "red_flag" ? "red_flag" : e.status;
  await prisma.session.update({
    where: { id: session.id },
    data: { status, endReason: status === "red_flag" ? "red_flag" : e.endReason, activeSeconds: e.activeSeconds, endedAt: new Date() },
  });
  await trendFlags(session.patientId, session.id, status);
  return ok({ ok: true });
});

/** Slow-moving signals for the therapist: repeated missed calls and a big accuracy drop. */
async function trendFlags(patientId: string, sessionId: string, status: string) {
  const recent = await prisma.session.findMany({
    where: { patientId, status: { not: "in_progress" } },
    orderBy: { startedAt: "desc" },
    take: 6,
    include: { attempts: true },
  });
  const open = async (type: string) => prisma.flag.findFirst({ where: { patientId, type, resolved: false } });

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
