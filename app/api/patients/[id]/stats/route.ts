import { z } from "zod";
import { handle, ok, parse, requirePatient } from "@/lib/api";
import { prisma } from "@/lib/db";
import { accuracy, currentStreak, dailySeries, hardestItems, hintDistribution, type SessionLike } from "@/lib/stats";

const Query = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

/** Aggregated numbers for charts. Therapist overrides are applied (stats use effective scores). */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/patients/[id]/stats">) => {
  const { patient } = await requirePatient((await ctx.params).id);
  const q = parse(Query, Object.fromEntries(new URL(req.url).searchParams));
  const to = q.to ?? new Date();
  const from = q.from ?? new Date(to.getTime() - 13 * 24 * 60 * 60 * 1000);
  const sessions = (await prisma.session.findMany({
    where: { patientId: patient.id, startedAt: { gte: from, lte: to } },
    include: { attempts: true },
  })) as SessionLike[];
  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1);
  const attempts = sessions.flatMap((s) => s.attempts);
  return ok({
    from,
    to,
    sessions: sessions.length,
    completed: sessions.filter((s) => s.status === "completed").length,
    missed: sessions.filter((s) => s.status === "missed").length,
    minutes: Math.round(sessions.reduce((a, s) => a + s.activeSeconds, 0) / 60),
    accuracy: accuracy(attempts),
    streak: currentStreak(sessions, to),
    daily: dailySeries(sessions, Math.min(days, 90), to),
    hints: hintDistribution(attempts),
    hardest: hardestItems(attempts),
  });
});
