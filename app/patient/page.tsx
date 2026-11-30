import Link from "next/link";
import { redirect } from "next/navigation";
import { Phone, Play, Star } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { LogoutButton } from "@/components/logout-button";
import { currentPatient } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const metadata = { title: "My practice · Vaakya.ai" };

const HELLO: Record<string, string> = { kn: "ನಮಸ್ಕಾರ", hi: "नमस्ते", mr: "नमस्कार", en: "Hello" };

function prettyPhone(e164: string) {
  const d = e164.replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : e164;
}

function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function label(status: string, correct: number, total: number) {
  if (status === "missed") return { text: "Missed", stars: 0 };
  if (status === "red_flag") return { text: "Stopped for safety", stars: 0 };
  const r = total ? correct / total : 0;
  if (r >= 0.7) return { text: "Wonderful", stars: 3 };
  if (r >= 0.4) return { text: "Good effort", stars: 2 };
  return { text: "Well tried", stars: 1 };
}

export default async function PatientHome() {
  const patient = await currentPatient();
  if (!patient) redirect("/login?as=patient");

  const line = process.env.SARVAM_AGENT_PHONE_NUMBER?.trim() || "+918064270577";
  const weekAgo = daysAgo(7);
  const sessions = await prisma.session.findMany({
    where: { patientId: patient.id, status: { not: "in_progress" } },
    orderBy: { startedAt: "desc" },
    take: 30,
    include: { attempts: { select: { finalScore: true } } },
  });
  const done = sessions.filter((s) => s.status === "completed" || s.status === "ended_early");
  const daysThisWeek = new Set(done.filter((s) => s.startedAt >= weekAgo).map((s) => s.startedAt.toDateString())).size;
  // Streak counts back from today (or yesterday, if today is not done yet).
  const days = new Set(done.map((s) => s.startedAt.toDateString()));
  const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (days.has(d.toDateString()) && streak < 366) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  const first = patient.honorificName || patient.name.split(/\s+/)[0];

  return (
    <main className="min-h-dvh bg-background">
      <header className="bg-neel-deep text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <Wordmark className="text-xl" />
          <LogoutButton />
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <section>
          <p lang={patient.preferredLanguage} className="font-display text-5xl font-semibold text-haldi-ink sm:text-6xl">
            {HELLO[patient.preferredLanguage] ?? "Hello"}
          </p>
          <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">{first}</h1>
          {patient.caregiverName && <p className="mt-2 text-xl text-muted-foreground">With {patient.caregiverName}</p>}
        </section>

        <Link
          href={`/call/${patient.id}`}
          className="flex min-h-28 items-center gap-5 rounded-3xl bg-neel px-6 py-6 text-white shadow-lg transition hover:brightness-110 focus-visible:outline-4 focus-visible:outline-haldi dark:text-neel-deep"
        >
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-haldi text-neel-deep">
            <Play className="size-8" aria-hidden />
          </span>
          <span>
            <span className="block font-display text-3xl font-semibold">Start today&apos;s practice</span>
            <span className="block text-lg opacity-85">About 10 minutes, on this screen</span>
          </span>
        </Link>

        <a
          href={`tel:${line}`}
          className="flex min-h-28 items-center gap-5 rounded-3xl border-2 border-haldi bg-card px-6 py-6 shadow-sm transition hover:bg-haldi-soft focus-visible:outline-4 focus-visible:outline-haldi"
        >
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-haldi-soft text-haldi-ink">
            <Phone className="size-8" aria-hidden />
          </span>
          <span>
            <span className="block font-display text-3xl font-semibold">Call Vaakya on the phone</span>
            <span className="block text-2xl font-semibold tracking-wide text-haldi-ink">{prettyPhone(line)}</span>
            <span className="mt-1 block text-lg text-muted-foreground">A kind voice coach answers any time and practises with you in your language.</span>
          </span>
        </a>

        <section className="grid grid-cols-2 gap-4">
          <div className="rounded-3xl bg-card p-5 shadow-sm">
            <p className="text-lg text-muted-foreground">Practice days this week</p>
            <p className="font-display text-5xl font-semibold">{daysThisWeek}<span className="text-2xl text-muted-foreground"> / 7</span></p>
          </div>
          <div className="rounded-3xl bg-card p-5 shadow-sm">
            <p className="text-lg text-muted-foreground">Days in a row</p>
            <p className="font-display text-5xl font-semibold">{streak}</p>
          </div>
        </section>

        <section className="rounded-3xl bg-card p-5 shadow-sm">
          <h2 className="text-2xl font-semibold">Recent practice</h2>
          {sessions.length === 0 ? (
            <p className="mt-3 text-lg text-muted-foreground">No practice yet. Today is a good day to start.</p>
          ) : (
            <ul className="mt-3 divide-y">
              {sessions.slice(0, 5).map((s) => {
                const correct = s.attempts.filter((a) => a.finalScore === "correct").length;
                const l = label(s.status, correct, s.attempts.length);
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-lg">
                    <span>{s.startedAt.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</span>
                    <span className="flex items-center gap-2">
                      <span aria-hidden className="flex">
                        {[0, 1, 2].map((i) => (
                          <Star key={i} className={`size-5 ${i < l.stars ? "fill-haldi text-haldi" : "text-muted-foreground/30"}`} />
                        ))}
                      </span>
                      <span className="font-medium">{l.text}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <p className="pb-6 text-center text-base text-muted-foreground">
          In an emergency, call <a href="tel:108" className="font-semibold text-danger underline">108</a>. Questions about medicines go to your doctor.
        </p>
      </div>
    </main>
  );
}
