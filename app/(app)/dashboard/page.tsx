import Link from "next/link";
import { AlertTriangle, Plus } from "lucide-react";
import { LangChips, TodayStatus } from "@/components/badges";
import { Sparkline } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { currentTherapist } from "@/lib/auth";
import { dashboardRows, redFlagBanner } from "@/lib/server/patient-data";

export const metadata = { title: "Dashboard · Vaakya.ai" };

export default async function DashboardPage() {
  const t = (await currentTherapist())!;
  const [rows, alerts] = await Promise.all([dashboardRows(t.id), redFlagBanner(t.id)]);
  return (
    <div className="space-y-6">
      {alerts.map((f) => (
        <div key={f.id} role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-600 px-4 py-3 text-white">
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-5" aria-hidden />
            Safety alert for {f.patient.name} at {f.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}: {f.message}
          </p>
          <Button asChild variant="secondary" size="sm">
            <Link href={`/patients/${f.patient.id}`}>View</Link>
          </Button>
        </div>
      ))}

      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Patients</h1>
          <p className="text-sm text-muted-foreground">Today&apos;s practice and the last 7 days at a glance.</p>
        </div>
        <Button asChild>
          <Link href="/patients/new"><Plus className="size-4" aria-hidden /> New patient</Link>
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Age</TableHead>
              <TableHead>Languages</TableHead>
              <TableHead>Today</TableHead>
              <TableHead>Accuracy, last 7 days</TableHead>
              <TableHead className="text-right">Minutes this week</TableHead>
              <TableHead className="text-right">Open flags</TableHead>
              <TableHead><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">
                  <Link href={`/patients/${r.id}`} className="hover:underline">{r.name}</Link>
                </TableCell>
                <TableCell>{r.age}</TableCell>
                <TableCell><LangChips langs={r.knownLanguages} preferred={r.preferredLanguage} /></TableCell>
                <TableCell><TodayStatus status={r.status} /></TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Sparkline data={r.spark} label={`${r.name} accuracy over the last 7 days`} />
                    {r.lastAccuracy !== null && <span className="text-xs text-muted-foreground">{Math.round(r.lastAccuracy * 100)}%</span>}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.minutesThisWeek}</TableCell>
                <TableCell className="text-right">
                  {r.openFlags ? (
                    <span className="inline-flex min-w-6 justify-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">{r.openFlags}</span>
                  ) : (
                    <span className="text-muted-foreground">0</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/call/${r.id}`}>Start call</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  No patients yet. Add your first patient to start.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
