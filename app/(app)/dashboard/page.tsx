import Link from "next/link";
import { AlertTriangle, Phone, Plus } from "lucide-react";
import { Avatar } from "@/components/brand";
import { LangChips, TodayStatus } from "@/components/badges";
import { Sparkline } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { currentTherapist } from "@/lib/auth";
import { dashboardRows, redFlagBanner } from "@/lib/server/patient-data";

export const metadata = { title: "Dashboard · Vaakya.ai" };

function greeting(d: Date) {
  const h = Number(d.toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage() {
  const t = (await currentTherapist())!;
  const [rows, alerts] = await Promise.all([dashboardRows(t.id), redFlagBanner(t.id)]);
  const now = new Date();
  const done = rows.filter((r) => r.status === "completed").length;
  const attention = rows.filter((r) => r.openFlags > 0 || r.status === "alert").length;
  const minutes = Math.round(rows.reduce((a, r) => a + r.minutesThisWeek, 0));
  const surname = t.name.replace(/^Dr\.?\s*/, "").split(/\s+/).at(-1);

  return (
    <div className="space-y-8">
      {alerts.map((f) => (
        <div
          key={f.id}
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger px-5 py-4 text-white shadow-[0_12px_30px_-14px_rgb(184_49_42/0.7)] dark:text-neel-deep"
        >
          <p className="flex items-start gap-3 font-medium">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>
              Safety alert for {f.patient.name} at {f.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}: {f.message}
            </span>
          </p>
          <Button asChild size="sm" className="h-9 bg-white px-4 text-danger hover:bg-white/90 dark:bg-neel-deep dark:text-white">
            <Link href={`/patients/${f.patient.id}`}>Open patient</Link>
          </Button>
        </div>
      ))}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted-foreground">
            {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}
          </p>
          <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">
            {greeting(now)}, Dr. {surname}
          </h1>
          {rows.length > 0 && (
            <p className="mt-2 max-w-3xl text-lg text-muted-foreground">
              {done} of {rows.length} {rows.length === 1 ? "patient has" : "patients have"} practised today.{" "}
              {attention > 0 ? `${attention} ${attention === 1 ? "needs" : "need"} your attention. ` : "Nothing needs your attention. "}
              {minutes} {minutes === 1 ? "minute" : "minutes"} of practice this week.
            </p>
          )}
        </div>
        <Button asChild className="h-10 px-4">
          <Link href="/patients/new">
            <Plus className="size-4" aria-hidden /> New patient
          </Link>
        </Button>
      </div>

      <section aria-labelledby="roster-title" className="overflow-hidden rounded-2xl border bg-card">
        <h2 id="roster-title" className="sr-only">Patients</h2>
        <div
          aria-hidden
          className="hidden grid-cols-[minmax(14rem,1.6fr)_8rem_minmax(9rem,1fr)_5rem_4.5rem_8rem] gap-4 border-b bg-muted/50 px-5 py-2.5 text-xs font-medium text-muted-foreground lg:grid"
        >
          <span>Patient</span>
          <span>Today</span>
          <span>Accuracy, last 7 days</span>
          <span className="text-right">Min/week</span>
          <span className="text-right">Flags</span>
          <span />
        </div>
        <ul className="divide-y">
          {rows.map((r) => (
            <li
              key={r.id}
              className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-muted/40 lg:grid-cols-[minmax(14rem,1.6fr)_8rem_minmax(9rem,1fr)_5rem_4.5rem_8rem]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={r.name} />
                <div className="min-w-0 space-y-1">
                  <Link href={`/patients/${r.id}`} className="block truncate font-display text-lg leading-tight font-semibold underline-offset-4 hover:underline">
                    {r.name}
                  </Link>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span>{r.age} yrs</span>
                    <LangChips langs={r.knownLanguages} preferred={r.preferredLanguage} />
                  </div>
                </div>
              </div>
              <div className="justify-self-end lg:justify-self-start">
                <span className="sr-only">Today: </span>
                <TodayStatus status={r.status} />
              </div>
              <div className="col-span-2 flex items-center gap-3 lg:col-span-1">
                <span className="text-xs text-muted-foreground lg:hidden">Last 7 days</span>
                <Sparkline data={r.spark} label={`${r.name} accuracy over the last 7 days`} />
                {r.lastAccuracy !== null && <span className="font-display text-lg font-semibold tabular-nums">{Math.round(r.lastAccuracy * 100)}%</span>}
              </div>
              <div className="text-sm lg:text-right">
                <span className="text-muted-foreground lg:hidden">This week </span>
                <span className="font-semibold tabular-nums">{r.minutesThisWeek}</span>
                <span className="text-muted-foreground lg:hidden"> min</span>
              </div>
              <div className="justify-self-end text-right">
                <span className="sr-only">Open flags: </span>
                <span className="text-sm text-muted-foreground lg:hidden" aria-hidden>Flags </span>
                {r.openFlags ? (
                  <span className="inline-flex h-7 min-w-7 items-center justify-center gap-1 rounded-full bg-haldi-soft px-2 text-sm font-semibold text-haldi-ink">
                    <AlertTriangle className="size-3.5" aria-hidden />
                    {r.openFlags}
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">None</span>
                )}
              </div>
              <div className="col-span-2 lg:col-span-1 lg:justify-self-end">
                <Button asChild variant="outline" className="h-10 w-full gap-2 border-neel/30 px-4 text-neel hover:bg-neel-soft hover:text-neel lg:w-auto">
                  <Link href={`/call/${r.id}`}>
                    <Phone className="size-4" aria-hidden /> Start call
                  </Link>
                </Button>
              </div>
            </li>
          ))}
          {!rows.length && (
            <li className="px-5 py-14 text-center">
              <p className="font-display text-xl font-semibold">No patients yet</p>
              <p className="mt-1 text-muted-foreground">Add a patient, set their languages and plan, then start the first practice call.</p>
              <Button asChild className="mt-5 h-10 px-4">
                <Link href="/patients/new">
                  <Plus className="size-4" aria-hidden /> Add a patient
                </Link>
              </Button>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
