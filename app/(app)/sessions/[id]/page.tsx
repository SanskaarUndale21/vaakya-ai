import Link from "next/link";
import { notFound } from "next/navigation";
import { AttemptRow } from "@/components/attempt-row";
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
    <div className="space-y-6">
      <div>
        <Link href={`/patients/${session.patient.id}?tab=sessions`} className="text-sm text-muted-foreground hover:underline">← {session.patient.name}</Link>
        <h1 className="mt-1 text-2xl font-semibold">Session on {session.startedAt.toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" })}</h1>
      </div>
      <dl className="grid gap-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-3 lg:grid-cols-7">
        <Meta k="Duration" v={`${Math.floor(session.activeSeconds / 60)} min ${session.activeSeconds % 60} s`} />
        <Meta k="Status" v={session.status.replace("_", " ")} />
        <Meta k="End reason" v={session.endReason?.replace("_", " ") ?? "–"} />
        <Meta k="Language" v={LANG_LABEL[session.language as Lang] ?? session.language} />
        <Meta k="Channel" v={session.channel === "phone" ? "Phone call" : session.channel === "app" ? "Phone app" : "Web"} />
        <Meta k="Items" v={String(session.attempts.length)} />
        <Meta k="Accuracy" v={acc === null ? "–" : `${Math.round(acc * 100)}%`} />
      </dl>

      {session.flags.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-medium">Flags raised</h2>
          <FlagList flags={session.flags.filter((f) => !f.resolved).map((f) => ({ ...f, createdAt: f.createdAt.toISOString() }))} />
          {session.flags.some((f) => f.resolved) && <p className="text-sm text-muted-foreground">{session.flags.filter((f) => f.resolved).length} resolved flag(s) hidden.</p>}
        </section>
      )}

      {call && (
        <section className="space-y-2">
          <h2 className="font-medium">Phone call ({LANG_LABEL[session.language as Lang] ?? session.language})</h2>
          <p className="text-sm text-muted-foreground">
            Status: {call.status.replace("_", " ")}
            {call.failureReason ? ` (${call.failureReason})` : ""}
            {!call.webhook && call.status === "dialing" ? ". Results arrive only when PUBLIC_BASE_URL is set." : ""}
          </p>
          {call.transcript && call.transcript.length > 0 && (
            <ol className="space-y-1 rounded-xl border bg-card p-4 text-sm">
              {call.transcript.map((l, i) => (
                <li key={i} className={l.role === "agent" ? "text-muted-foreground" : "font-medium"}>
                  <span className="mr-2 text-xs uppercase">{l.role === "agent" ? "Vaakya" : "Patient"}</span>
                  {l.text}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-medium">Attempts</h2>
        {session.attempts.length === 0 && <p className="text-sm text-muted-foreground">No attempts recorded.</p>}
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

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium capitalize">{v}</dd>
    </div>
  );
}
