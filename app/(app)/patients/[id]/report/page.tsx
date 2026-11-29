import Link from "next/link";
import { notFound } from "next/navigation";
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
    <article className="mx-auto max-w-4xl space-y-6 print:max-w-none">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href={`/patients/${id}`} className="text-sm text-muted-foreground hover:underline">← {patient.name}</Link>
        <div className="flex items-center gap-2 text-sm">
          <Link className="rounded-md border px-3 py-1.5 hover:bg-accent" href={`?week=${shift(-1)}`}>← Previous week</Link>
          <Link className="rounded-md border px-3 py-1.5 hover:bg-accent" href={`?week=${shift(1)}`}>Next week →</Link>
          <ReportActions />
        </div>
      </div>

      <header className="border-b pb-4">
        <p className="text-sm text-muted-foreground">Vaakya.ai weekly speech practice report · week {week}</p>
        <h1 className="text-2xl font-semibold">{patient.name}, {patient.age}</h1>
        <p className="text-sm text-muted-foreground">
          {fmtDate(start)} to {fmtDate(lastDay < start ? start : lastDay)} · languages: {parseLangs(patient.knownLanguages).map((l) => LANG_LABEL[l]).join(", ")} · prepared for Dr. {t.name.replace(/^Dr\.?\s*/, "")}
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-4">
        <Num label="Sessions completed" value={`${sessions.filter((s) => s.status === "completed").length} of 7 days`} />
        <Num label="Missed calls" value={String(sessions.filter((s) => s.status === "missed").length)} />
        <Num label="Practice time" value={`${minutes} min`} sub="target 60 min" />
        <Num label="Accuracy" value={pct(acc)} sub={prevAcc === null || acc === null ? "no previous week" : `${acc >= prevAcc ? "up" : "down"} from ${pct(prevAcc)} last week`} />
      </section>
      <p className="text-sm text-muted-foreground">
        Help needed this week: {hints.noHint} answered without a hint, {hints.hint1} after a meaning hint, {hints.hint2} after a first-sound hint, {hints.modelled} after modelling.
        {overrides > 0 && ` ${overrides} score${overrides === 1 ? "" : "s"} adjusted by the therapist and included above.`}
      </p>

      <section className="break-inside-avoid rounded-xl border bg-card p-4">
        <h2 className="mb-2 font-medium">Accuracy by exercise type</h2>
        <AccuracyTrend data={daily} />
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="break-inside-avoid rounded-xl border bg-card p-4">
          <h2 className="mb-2 font-medium">Practice minutes per day</h2>
          <MinutesBars data={daily} />
        </section>
        <section className="break-inside-avoid rounded-xl border bg-card p-4">
          <h2 className="mb-2 font-medium">Help needed per day</h2>
          <HintBars data={hintsDaily} />
        </section>
      </div>

      <section className="break-inside-avoid space-y-2">
        <h2 className="font-medium">Top 5 hardest items</h2>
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
        <h2 className="font-medium">Flags this week</h2>
        <FlagList readOnly flags={flags.map((f) => ({ ...f, message: f.resolved ? `${f.message} (resolved)` : f.message, createdAt: f.createdAt.toISOString() }))} />
      </section>

      <section className="break-inside-avoid space-y-2">
        <h2 className="font-medium">Therapist notes</h2>
        <textarea
          aria-label="Therapist notes for this report"
          rows={5}
          placeholder="Observations, plan changes, advice for the family…"
          className="w-full rounded-lg border bg-background p-3 text-sm print:border-0 print:p-0"
        />
      </section>
    </article>
  );
}

function Num({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
