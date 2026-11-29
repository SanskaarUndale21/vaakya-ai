import "server-only";
import { prisma } from "@/lib/db";
import { accuracy, dailySeries, dayKey, type SessionLike } from "@/lib/stats";

const DAY = 24 * 60 * 60 * 1000;

export type TodayStatus = "completed" | "missed" | "not_yet" | "alert" | "in_progress";

export async function dashboardRows(therapistId: string) {
  const patients = await prisma.patient.findMany({
    where: { therapistId },
    orderBy: { name: "asc" },
    include: {
      flags: { where: { resolved: false } },
      sessions: {
        where: { startedAt: { gte: new Date(Date.now() - 14 * DAY) } },
        include: { attempts: true },
        orderBy: { startedAt: "desc" },
      },
    },
  });
  const today = dayKey(new Date());
  const weekStart = startOfWeek(new Date());
  return patients.map((p) => {
    const todays = p.sessions.filter((s) => dayKey(s.startedAt) === today);
    let status: TodayStatus = "not_yet";
    if (p.flags.some((f) => f.type === "red_flag")) status = "alert";
    else if (todays.some((s) => s.status === "completed" || s.status === "ended_early")) status = "completed";
    else if (todays.some((s) => s.status === "in_progress")) status = "in_progress";
    else if (todays.some((s) => s.status === "missed")) status = "missed";
    const spark = dailySeries(p.sessions as SessionLike[], 7).map((d) => ({ day: d.day, accuracy: d.accuracy }));
    const minutesThisWeek = Math.round(
      p.sessions.filter((s) => s.startedAt >= weekStart).reduce((a, s) => a + s.activeSeconds, 0) / 60,
    );
    return {
      id: p.id,
      name: p.name,
      age: p.age,
      knownLanguages: JSON.parse(p.knownLanguages) as string[],
      preferredLanguage: p.preferredLanguage,
      status,
      spark,
      lastAccuracy: accuracy(p.sessions.find((s) => s.status === "completed")?.attempts ?? []),
      minutesThisWeek,
      openFlags: p.flags.length,
    };
  });
}

/** Monday 00:00 of the week containing `d`. */
export function startOfWeek(d: Date) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** ISO week string YYYY-WW for a date. */
export function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / DAY + 1) / 7);
  return `${t.getUTCFullYear()}-${String(week).padStart(2, "0")}`;
}

/** Monday of an ISO week string. */
export function weekStartFromIso(week: string): Date | null {
  const m = week.match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return null;
  const [y, w] = [Number(m[1]), Number(m[2])];
  const jan4 = new Date(y, 0, 4);
  const monday = startOfWeek(jan4);
  monday.setDate(monday.getDate() + (w - 1) * 7);
  return monday;
}

export async function redFlagBanner(therapistId: string) {
  return prisma.flag.findMany({
    where: { type: "red_flag", resolved: false, patient: { therapistId } },
    include: { patient: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
}
