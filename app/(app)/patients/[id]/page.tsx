import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ChevronLeft, Clock, FileText, Pencil, Phone, UserRound } from "lucide-react";
import { Avatar } from "@/components/brand";
import { LangChips, SessionStatus } from "@/components/badges";
import { AccuracyTrend, HintBars } from "@/components/charts/charts";
import { FlagList } from "@/components/flag-list";
import { PhoneCallButton } from "@/components/phone-call-button";
import { PlanEditor } from "@/components/plan-editor";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { callingConfig } from "@/lib/adapters/config";
import { currentTherapist } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseIds, toCatalogItem } from "@/lib/server/items";
import { isoWeek, startOfWeek } from "@/lib/server/patient-data";
import { accuracy, currentStreak, dailySeries, dayKey, hintDistribution, type SessionLike } from "@/lib/stats";
import { parseLangs } from "@/lib/types";

const DAY = 24 * 60 * 60 * 1000;
const WEEKLY_TARGET_MIN = 60;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

export const metadata = { title: "Patient · Vaakya.ai" };

export default async function PatientPage(props: PageProps<"/patients/[id]">) {
  const t = (await currentTherapist())!;
  const { id } = await props.params;
  const sp = await props.searchParams;
  const patient = await prisma.patient.findFirst({
    where: { id, therapistId: t.id },
    include: {
      plan: true,
      flags: { where: { resolved: false }, orderBy: { createdAt: "desc" } },
      sessions: {
        where: { startedAt: { gte: daysAgo(60) } },
        orderBy: { startedAt: "desc" },
        include: { attempts: true },
      },
    },
  });
  if (!patient) notFound();
  const calling = callingConfig();
  const items = (await prisma.item.findMany({ orderBy: [{ type: "asc" }, { difficulty: "asc" }] })).map(toCatalogItem);
  const sessions = patient.sessions as (SessionLike & (typeof patient.sessions)[number])[];

  const weekStart = startOfWeek(new Date());
  const weekMinutes = Math.round(sessions.filter((s) => s.startedAt >= weekStart).reduce((a, s) => a + s.activeSeconds, 0) / 60);
  const trend = dailySeries(sessions, 14);
  const hints = trend.map((d) => ({
    day: d.day,
    ...hintDistribution(sessions.filter((s) => dayKey(s.startedAt) === d.day).flatMap((s) => s.attempts)),
  }));
  const streak = currentStreak(sessions);
  const redFlags = patient.flags.filter((f) => f.type === "red_flag");
  const langs = parseLangs(patient.knownLanguages);
  const plan = patient.plan;
  const tab = typeof sp.tab === "string" ? sp.tab : "overview";

  const openFlags = patient.flags.map((f) => ({ id: f.id, type: f.type, severity: f.severity, message: f.message, transcript: f.transcript, createdAt: f.createdAt.toISOString(), sessionId: f.sessionId }));

  return (
    <div className="space-y-8">
      {redFlags.map((f) => (
        <div key={f.id} role="alert" className="flex items-start gap-3 rounded-2xl bg-danger px-5 py-4 font-medium text-white dark:text-neel-deep">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>Safety alert: {f.message} Resolve it below once you have checked on the patient.</span>
        </div>
      ))}

      <div className="space-y-5">
        <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> All patients
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex min-w-0 items-start gap-4">
            <Avatar name={patient.name} size="lg" />
            <div className="min-w-0 space-y-2">
              <h1 className="text-3xl font-semibold sm:text-4xl">{patient.name}</h1>
              <LangChips langs={langs} preferred={patient.preferredLanguage} />
              <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                <li>{patient.age} years</li>
                <li>Called “{patient.honorificName}”</li>
                <li className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden /> Daily call at {patient.callTime}</li>
                {patient.caregiverName && (
                  <li className="inline-flex items-center gap-1">
                    <UserRound className="size-3.5" aria-hidden />
                    {patient.caregiverPhone ? `${patient.caregiverName}, ${patient.caregiverPhone}` : patient.caregiverName}
                  </li>
                )}
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline"><Link href={`/patients/${patient.id}/edit`}><Pencil className="size-4" aria-hidden /> Edit</Link></Button>
            <Button asChild variant="outline"><Link href={`/patients/${patient.id}/report?week=${isoWeek(new Date())}`}><FileText className="size-4" aria-hidden /> Weekly report</Link></Button>
            <PhoneCallButton
              patientId={patient.id}
              enabled={calling.enabled && Boolean(patient.caregiverPhone)}
              reason={calling.enabled ? "Add a caregiver phone number first" : `Phone calls need Sarvam voice agent settings: ${calling.missing.join(", ")}`}
            />
            <Button asChild><Link href={`/call/${patient.id}`}><Phone className="size-4" aria-hidden /> Start call</Link></Button>
          </div>
        </div>
        {patient.notes && (
          <p className="max-w-3xl border-l-4 border-haldi bg-card py-3 pr-4 pl-4 text-[15px] rounded-r-xl">
            <span className="font-semibold">Therapist notes. </span>
            {patient.notes}
          </p>
        )}
      </div>

      <Tabs defaultValue={tab}>
        <TabsList variant="line" className="h-11 w-full justify-start gap-6 border-b">
          <TabsTrigger value="overview" className="flex-none px-0 text-[15px] data-active:text-neel after:bg-haldi">Overview</TabsTrigger>
          <TabsTrigger value="plan" className="flex-none px-0 text-[15px] data-active:text-neel after:bg-haldi">Plan</TabsTrigger>
          <TabsTrigger value="sessions" className="flex-none px-0 text-[15px] data-active:text-neel after:bg-haldi">
            Sessions <span className="ml-1 rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">{sessions.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6 pt-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Practice this week" value={`${weekMinutes}`} unit={`of ${WEEKLY_TARGET_MIN} min`}>
              <div className="mt-3 h-2.5 rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={WEEKLY_TARGET_MIN} aria-valuenow={weekMinutes} aria-label="Weekly practice minutes">
                <div className="h-2.5 rounded-full bg-haldi" style={{ width: `${Math.min(100, (weekMinutes / WEEKLY_TARGET_MIN) * 100)}%` }} />
              </div>
            </Stat>
            <Stat label="Current streak" value={`${streak}`} unit={streak === 1 ? "day in a row" : "days in a row"} />
            <Stat label="Last session accuracy" value={fmtPct(accuracy(sessions.find((s) => s.status === "completed")?.attempts ?? []))} />
          </div>

          {openFlags.length > 0 && (
            <Panel title="Open flags" note="Mark a flag resolved once you have followed up.">
              <FlagList flags={openFlags} />
            </Panel>
          )}
          <div className="grid gap-6 xl:grid-cols-2">
            <Panel title="Accuracy, last 14 days" note="Share of items answered correctly, by exercise type.">
              <AccuracyTrend data={trend} />
            </Panel>
            <Panel title="How much help was needed" note="Hint level reached for each item, per day.">
              <HintBars data={hints} />
            </Panel>
          </div>
          {openFlags.length === 0 && (
            <p className="rounded-2xl border border-dashed px-5 py-4 text-sm text-muted-foreground">No open flags for {patient.name.split(/\s+/)[0]}.</p>
          )}
        </TabsContent>

        <TabsContent value="plan" className="pt-4">
          <PlanEditor
            patientId={patient.id}
            items={items}
            initial={{
              warmupEnabled: plan?.warmupEnabled ?? true,
              namingCount: plan?.namingCount ?? 8,
              repetitionCount: plan?.repetitionCount ?? 4,
              completionCount: plan?.completionCount ?? 4,
              difficulty: plan?.difficulty ?? 1,
              itemIds: parseIds(plan?.itemIds),
              hintDelaySec: plan?.hintDelaySec ?? 10,
              maxHints: plan?.maxHints ?? 3,
              sessionMaxMinutes: plan?.sessionMaxMinutes ?? 12,
            }}
          />
        </TabsContent>

        <TabsContent value="sessions" className="pt-4">
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-5">Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>End reason</TableHead>
                  <TableHead className="text-right">Minutes</TableHead>
                  <TableHead className="pr-5 text-right">Accuracy</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="py-3 pl-5">
                      <Link className="font-medium text-neel underline-offset-4 hover:underline" href={`/sessions/${s.id}`}>
                        {s.startedAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                      </Link>
                    </TableCell>
                    <TableCell><SessionStatus status={s.status} /></TableCell>
                    <TableCell className="text-muted-foreground capitalize">{s.endReason?.replace("_", " ") ?? "–"}</TableCell>
                    <TableCell className="text-right tabular-nums">{Math.round(s.activeSeconds / 60)}</TableCell>
                    <TableCell className="pr-5 text-right font-semibold tabular-nums">{fmtPct(accuracy(s.attempts))}</TableCell>
                  </TableRow>
                ))}
                {!sessions.length && (
                  <TableRow><TableCell colSpan={5} className="py-12 text-center text-muted-foreground">No sessions yet. Start the first practice call.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

const fmtPct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);

function Stat({ label, value, unit, children }: { label: string; value: string; unit?: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="font-display text-4xl font-semibold tabular-nums">{value}</span>
        {unit && <span className="text-muted-foreground">{unit}</span>}
      </p>
      {children}
    </div>
  );
}

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {note && <p className="mt-0.5 text-sm text-muted-foreground">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
