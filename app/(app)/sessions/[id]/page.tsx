import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { AttemptRow } from "@/components/attempt-row";
import { SessionStatus } from "@/components/badges";
import { FlagList } from "@/components/flag-list";
import { currentTherapist } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { CallData } from "@/lib/server/phone-call";
import { accuracy } from "@/lib/stats";
import { LANG_LABEL, type Lang } from "@/lib/types";

export const metadata = { title: "Session review · Vaakya.ai" };

export default async function SessionPage(props: PageProps<"/sessions/[id]">) {
  const t = (await currentTherapist())!;
  const { id } = await props.params;
  const session = await prisma.session.findFirst({
    where: { id, patient: { therapistId: t.id } },
    include: {
      patient: { select: { id: true, name: true } },
      flags: { orderBy: { createdAt: "asc" } },
      attempts: { orderBy: { createdAt: "asc" }, include: { turns: { orderBy: { createdAt: "asc" } } } },
    },
  });
  if (!session) notFound();
  const items = await prisma.item.findMany({ where: { id: { in: session.attempts.map((a) => a.itemId) } } });
  const byId = new Map(items.map((i) => [i.id, i]));
  const acc = accuracy(session.attempts);
  const call = session.callData ? (JSON.parse(session.callData) as CallData) : null;

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link href={`/patients/${session.patient.id}?tab=sessions`} className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> {session.patient.name}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold">{session.startedAt.toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" })}</h1>
          <SessionStatus status={session.status} />
        </div>
        <p className="text-muted-foreground">Session review for {session.patient.name}. Open any answer to hear it and change its score.</p>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-3 lg:grid-cols-6">
        <Meta k="Accuracy" v={acc === null ? "–" : `${Math.round(acc * 100)}%`} big />
        <Meta k="Duration" v={`${Math.floor(session.activeSeconds / 60)} min ${session.activeSeconds % 60} s`} />
        <Meta k="Items" v={String(session.attempts.length)} />
        <Meta k="Language" v={LANG_LABEL[session.language as Lang] ?? session.language} />
        <Meta k="Channel" v={session.channel === "phone" ? "Phone call" : session.channel === "app" ? "Phone app" : "Web"} />
        <Meta k="End reason" v={session.endReason?.replace("_", " ") ?? "–"} />
      </dl>

      {session.flags.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Flags raised</h2>
          <FlagList flags={session.flags.filter((f) => !f.resolved).map((f) => ({ ...f, createdAt: f.createdAt.toISOString() }))} />
          {session.flags.some((f) => f.resolved) && <p className="text-sm text-muted-foreground">{session.flags.filter((f) => f.resolved).length} resolved flag(s) hidden.</p>}
        </section>
      )}

      {call && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Phone call in {LANG_LABEL[session.language as Lang] ?? session.language}</h2>
          <p className="text-sm text-muted-foreground">
            Call status: <span className="font-medium text-foreground capitalize">{call.status.replace("_", " ")}</span>
            {call.failureReason ? ` (${call.failureReason})` : ""}
            {!call.webhook && call.status === "dialing" ? ". Results arrive only when PUBLIC_BASE_URL is set." : ""}
          </p>
          {call.transcript && call.transcript.length > 0 && (
            <ol className="space-y-2 rounded-2xl border bg-card p-4 sm:p-5">
              {call.transcript.map((l, i) => (
                <li key={i} className={l.role === "agent" ? "flex justify-start" : "flex justify-end"}>
                  <div className={l.role === "agent" ? "max-w-[80%] rounded-2xl rounded-bl-md bg-neel-soft px-4 py-2.5" : "max-w-[80%] rounded-2xl rounded-br-md bg-haldi-soft px-4 py-2.5"}>
                    <span className="block text-xs font-semibold text-muted-foreground">{l.role === "agent" ? "Vaakya" : session.patient.name.split(/\s+/)[0]}</span>
                    <span className="text-[15px]">{l.text}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Answers</h2>
        {session.attempts.length === 0 && <p className="rounded-2xl border border-dashed px-5 py-6 text-muted-foreground">No answers were recorded in this session.</p>}
        <ul className="space-y-2">
          {session.attempts.map((a, i) => {
            const item = byId.get(a.itemId);
            return (
              <AttemptRow
                key={a.id}
                index={i + 1}
                attempt={{
                  id: a.id,
                  itemId: a.itemId,
                  itemName: item?.englishName ?? a.itemId,
                  emoji: item?.imageEmoji ?? "•",
                  exerciseType: a.exerciseType,
                  hintLevelReached: a.hintLevelReached,
                  finalScore: a.finalScore,
                  therapistScore: a.therapistScore,
                  therapistComment: a.therapistComment,
                  turns: a.turns.map((tn) => ({ ...tn, createdAt: tn.createdAt.toISOString() })),
                }}
              />
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Meta({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <div className="bg-card px-4 py-3">
      <dt className="text-sm text-muted-foreground">{k}</dt>
      <dd className={big ? "font-display text-3xl font-semibold tabular-nums" : "mt-1 font-medium first-letter:uppercase"}>{v}</dd>
    </div>
  );
}
