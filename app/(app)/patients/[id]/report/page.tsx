import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { AccuracyTrend, HintBars, MinutesBars } from "@/components/charts/charts";
import { FlagList } from "@/components/flag-list";
import { ReportActions } from "@/components/report-actions";
import { currentTherapist } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isoWeek, weekStartFromIso } from "@/lib/server/patient-data";
import { accuracy, dailySeries, dayKey, hardestItems, hintDistribution, type SessionLike } from "@/lib/stats";
import { LANG_LABEL, parseLangs } from "@/lib/types";

export const metadata = { title: "Weekly report · Vaakya.ai" };

const DAY = 86_400_000;
const nowMs = () => Date.now();
const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);

export default async function ReportPage(props: PageProps<"/patients/[id]/report">) {
  const t = (await currentTherapist())!;
  const { id } = await props.params;
  const sp = await props.searchParams;
  const week = typeof sp.week === "string" && weekStartFromIso(sp.week) ? sp.week : isoWeek(new Date());
  const start = weekStartFromIso(week)!;
  const end = new Date(start.getTime() + 7 * DAY);
  const prevStart = new Date(start.getTime() - 7 * DAY);

  const patient = await prisma.patient.findFirst({ where: { id, therapistId: t.id } });
  if (!patient) notFound();
  const all = (await prisma.session.findMany({
    where: { patientId: id, startedAt: { gte: prevStart, lt: end } },
    include: { attempts: true },
    orderBy: { startedAt: "asc" },
  })) as (SessionLike & { id: string })[];
  const sessions = all.filter((s) => s.startedAt >= start);
  const prev = all.filter((s) => s.startedAt < start);
  const flags = await prisma.flag.findMany({ where: { patientId: id, createdAt: { gte: start, lt: end } }, orderBy: { createdAt: "asc" } });

  const attempts = sessions.flatMap((s) => s.attempts);
  const acc = accuracy(attempts);
  const prevAcc = accuracy(prev.flatMap((s) => s.attempts));
  const minutes = Math.round(sessions.reduce((a, s) => a + s.activeSeconds, 0) / 60);
  const lastDay = new Date(Math.min(end.getTime() - DAY, nowMs()));
  const daily = dailySeries(sessions, 7, new Date(start.getTime() + 6 * DAY));
  const hintsDaily = daily.map((d) => ({ day: d.day, ...hintDistribution(sessions.filter((s) => dayKey(s.startedAt) === d.day).flatMap((s) => s.attempts)) }));
  const hints = hintDistribution(attempts);
  const hard = hardestItems(attempts);
  const items = await prisma.item.findMany({ where: { id: { in: hard.map((h) => h.itemId) } } });
  const itemName = new Map(items.map((i) => [i.id, `${i.imageEmoji ?? ""} ${i.englishName}`]));
  const overrides = attempts.filter((a) => a.therapistScore).length;
  const fmtDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const shift = (n: number) => isoWeek(new Date(start.getTime() + n * 7 * DAY + DAY));

  return (
    <article className="mx-auto max-w-4xl space-y-8 print:max-w-none">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href={`/patients/${id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> {patient.name}
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link className="inline-flex h-9 items-center gap-1 rounded-lg border bg-card px-3 font-medium hover:bg-accent" href={`?week=${shift(-1)}`}>
            <ChevronLeft className="size-4" aria-hidden /> Previous week
          </Link>
          <Link className="inline-flex h-9 items-center gap-1 rounded-lg border bg-card px-3 font-medium hover:bg-accent" href={`?week=${shift(1)}`}>
            Next week <ChevronRight className="size-4" aria-hidden />
          </Link>
          <ReportActions />
        </div>
      </div>

      <header className="overflow-hidden rounded-2xl bg-neel-deep px-6 py-6 text-white print:rounded-none print:bg-white print:px-0 print:text-black">
        <div className="flex items-center justify-between gap-4">
          <Wordmark className="text-lg" />
          <span className="rounded-full bg-white/10 px-3 py-1 text-sm tabular-nums print:bg-transparent">Week {week}</span>
        </div>
        <h1 className="mt-6 text-3xl font-semibold sm:text-4xl">{patient.name}, {patient.age}</h1>
        <p className="mt-1 text-white/75 print:text-black/70">Weekly speech practice report, {fmtDate(start)} to {fmtDate(lastDay < start ? start : lastDay)}</p>
        <p className="mt-3 text-sm text-white/75 print:text-black/70">
          Languages: {parseLangs(patient.knownLanguages).map((l) => LANG_LABEL[l]).join(", ")}. Prepared for Dr. {t.name.replace(/^Dr\.?\s*/, "")}.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Num label="Sessions completed" value={`${sessions.filter((s) => s.status === "completed").length} of 7 days`} />
        <Num label="Missed calls" value={String(sessions.filter((s) => s.status === "missed").length)} />
        <Num label="Practice time" value={`${minutes} min`} sub="target 60 min" />
        <Num label="Accuracy" value={pct(acc)} sub={prevAcc === null || acc === null ? "no previous week" : `${acc >= prevAcc ? "up" : "down"} from ${pct(prevAcc)} last week`} />
      </section>
      <p className="max-w-prose text-[15px] text-muted-foreground">
        Help needed this week: {hints.noHint} answered without a hint, {hints.hint1} after a meaning hint, {hints.hint2} after a first-sound hint, {hints.modelled} after modelling.
        {overrides > 0 && ` ${overrides} score${overrides === 1 ? "" : "s"} adjusted by the therapist and included above.`}
      </p>

      <section className="break-inside-avoid rounded-2xl border bg-card p-5">
        <h2 className="mb-3 text-lg font-semibold">Accuracy by exercise type</h2>
        <AccuracyTrend data={daily} />
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="break-inside-avoid rounded-2xl border bg-card p-5">
          <h2 className="mb-3 text-lg font-semibold">Practice minutes per day</h2>
          <MinutesBars data={daily} />
        </section>
        <section className="break-inside-avoid rounded-2xl border bg-card p-5">
          <h2 className="mb-3 text-lg font-semibold">Help needed per day</h2>
          <HintBars data={hintsDaily} />
        </section>
      </div>

      <section className="break-inside-avoid space-y-2">
        <h2 className="text-lg font-semibold">Top 5 hardest items</h2>
        {hard.length === 0 ? (
          <p className="text-sm text-muted-foreground">No scored items this week.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr><th className="py-1 font-normal">Item</th><th className="font-normal">Tries</th><th className="font-normal">Correct</th><th className="font-normal">Average hint level</th></tr>
            </thead>
            <tbody>
              {hard.map((h) => (
                <tr key={h.itemId} className="border-t">
                  <td className="py-1.5">{itemName.get(h.itemId) ?? h.itemId}</td>
                  <td className="tabular-nums">{h.tries}</td>
                  <td className="tabular-nums">{pct(h.accuracy)}</td>
                  <td className="tabular-nums">{(h.hints / h.tries).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="break-inside-avoid space-y-2">
        <h2 className="text-lg font-semibold">Flags this week</h2>
        <FlagList readOnly flags={flags.map((f) => ({ ...f, message: f.resolved ? `${f.message} (resolved)` : f.message, createdAt: f.createdAt.toISOString() }))} />
      </section>

      <section className="break-inside-avoid space-y-2">
        <h2 className="text-lg font-semibold">Therapist notes</h2>
        <textarea
          aria-label="Therapist notes for this report"
          rows={5}
          placeholder="Observations, plan changes, advice for the family…"
          className="w-full rounded-xl border bg-card p-4 text-[15px] print:border-0 print:p-0"
        />
      </section>
    </article>
  );
}

function Num({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
