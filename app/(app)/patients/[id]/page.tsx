import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, FileText, Pencil, Phone } from "lucide-react";
import { LangChips } from "@/components/badges";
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

  return (
    <div className="space-y-6">
      {redFlags.map((f) => (
        <div key={f.id} role="alert" className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-3 font-medium text-white">
          <AlertTriangle className="size-5" aria-hidden /> Safety alert: {f.message} Resolve it below once you have checked on the patient.
        </div>
      ))}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">{patient.name}</h1>
          <p className="text-sm text-muted-foreground">
            {patient.age} years · addressed as “{patient.honorificName}” · call at {patient.callTime}
            {patient.caregiverName && <> · caregiver {patient.caregiverName}{patient.caregiverPhone && ` (${patient.caregiverPhone})`}</>}
          </p>
          <LangChips langs={langs} preferred={patient.preferredLanguage} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><Link href={`/patients/${patient.id}/edit`}><Pencil className="size-4" aria-hidden /> Edit</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href={`/patients/${patient.id}/report?week=${isoWeek(new Date())}`}><FileText className="size-4" aria-hidden /> Weekly report</Link></Button>
          <PhoneCallButton
            patientId={patient.id}
            enabled={calling.enabled && Boolean(patient.caregiverPhone)}
            reason={calling.enabled ? "Add a caregiver phone number first" : `Phone calls need Sarvam voice agent settings: ${calling.missing.join(", ")}`}
          />
          <Button asChild size="sm"><Link href={`/call/${patient.id}`}><Phone className="size-4" aria-hidden /> Start call</Link></Button>
        </div>
      </div>
      {patient.notes && <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm"><span className="font-medium">Notes:</span> {patient.notes}</p>}

      <Tabs defaultValue={tab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="plan">Plan</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6 pt-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Practice this week" value={`${weekMinutes} / ${WEEKLY_TARGET_MIN} min`}>
              <div className="mt-2 h-2 rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={WEEKLY_TARGET_MIN} aria-valuenow={weekMinutes} aria-label="Weekly practice minutes">
                <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.min(100, (weekMinutes / WEEKLY_TARGET_MIN) * 100)}%` }} />
              </div>
            </Stat>
            <Stat label="Current streak" value={`${streak} ${streak === 1 ? "day" : "days"}`} />
            <Stat label="Last session accuracy" value={fmtPct(accuracy(sessions.find((s) => s.status === "completed")?.attempts ?? []))} />
          </div>

          <section className="rounded-xl border bg-card p-4">
            <h2 className="mb-2 font-medium">Accuracy trend, last 14 days</h2>
            <AccuracyTrend data={trend} />
          </section>
          <section className="rounded-xl border bg-card p-4">
            <h2 className="mb-2 font-medium">How much help was needed</h2>
            <HintBars data={hints} />
          </section>
          <section className="rounded-xl border bg-card p-4">
            <h2 className="mb-3 font-medium">Open flags</h2>
            <FlagList flags={patient.flags.map((f) => ({ id: f.id, type: f.type, severity: f.severity, message: f.message, transcript: f.transcript, createdAt: f.createdAt.toISOString(), sessionId: f.sessionId }))} />
          </section>
        </TabsContent>

        <TabsContent value="plan" className="pt-2">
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

        <TabsContent value="sessions" className="pt-2">
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>End reason</TableHead>
                  <TableHead className="text-right">Minutes</TableHead>
                  <TableHead className="text-right">Accuracy</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <Link className="font-medium hover:underline" href={`/sessions/${s.id}`}>
                        {s.startedAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                      </Link>
                    </TableCell>
                    <TableCell><SessionStatus status={s.status} /></TableCell>
                    <TableCell className="text-muted-foreground">{s.endReason?.replace("_", " ") ?? "–"}</TableCell>
                    <TableCell className="text-right tabular-nums">{Math.round(s.activeSeconds / 60)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtPct(accuracy(s.attempts))}</TableCell>
                  </TableRow>
                ))}
                {!sessions.length && (
                  <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No sessions yet. Start the first practice call.</TableCell></TableRow>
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

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {children}
    </div>
  );
}

function SessionStatus({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    completed: ["Completed", "bg-emerald-50 text-emerald-800 border-emerald-200"],
    ended_early: ["Ended early", "bg-amber-50 text-amber-800 border-amber-200"],
    missed: ["Missed", "bg-muted text-muted-foreground"],
    red_flag: ["Red flag", "bg-red-50 text-red-800 border-red-300"],
    in_progress: ["In progress", "bg-sky-50 text-sky-800 border-sky-200"],
  };
  const [label, cls] = map[status] ?? [status, "bg-muted"];
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
}
