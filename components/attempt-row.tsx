"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { ScoreChip } from "@/components/badges";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type TurnView = {
  id: string;
  hintLevel: number;
  aiSaid: string;
  transcriptRaw: string | null;
  transcriptNorm: string | null;
  sttConfidence: number | null;
  matchScore: number | null;
  matchedAnswer: string | null;
  verdict: string;
  judgedBy: string;
  intent: string | null;
  audioPath: string | null;
  responseLatencyMs: number | null;
};

export type AttemptView = {
  id: string;
  itemId: string;
  itemName: string;
  emoji: string;
  exerciseType: string;
  hintLevelReached: number;
  finalScore: string;
  therapistScore: string | null;
  therapistComment: string | null;
  turns: TurnView[];
};

const HINT = ["no hint", "hint 1 (meaning)", "hint 2 (first sound)", "modelled"];

export function AttemptRow({ attempt, index }: { attempt: AttemptView; index: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(attempt.finalScore === "needs_review");
  const [score, setScore] = useState(attempt.therapistScore ?? "");
  const [comment, setComment] = useState(attempt.therapistComment ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = score !== (attempt.therapistScore ?? "") || comment !== (attempt.therapistComment ?? "");

  async function save() {
    setSaving(true);
    const res = await fetch(`/api/attempts/${attempt.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ therapistScore: score || null, therapistComment: comment || null }),
    });
    setSaving(false);
    if (!res.ok) return void toast.error("Could not save override");
    toast.success("Score saved. Reports now use it.");
    router.refresh();
  }

  return (
    <li className={cn("overflow-hidden rounded-2xl border bg-card", attempt.finalScore === "needs_review" && !attempt.therapistScore && "border-l-4 border-l-review")}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition-colors hover:bg-muted/40">
        <span className="w-5 text-sm text-muted-foreground tabular-nums">{index}</span>
        <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-2xl" aria-hidden>{attempt.emoji}</span>
        <span className="min-w-32 flex-1">
          <span className="block font-display text-base font-semibold">{attempt.itemName}</span>
          <span className="block text-xs text-muted-foreground first-letter:uppercase">{attempt.exerciseType}, {HINT[attempt.hintLevelReached]}</span>
        </span>
        <ScoreChip score={attempt.finalScore} />
        {attempt.therapistScore && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            changed to <ScoreChip score={attempt.therapistScore} /> by therapist
          </span>
        )}
        <ChevronDown className={cn("size-4 text-muted-foreground transition", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="space-y-4 border-t bg-muted/20 p-4">
          <ol className="space-y-3">
            {attempt.turns.map((t) => (
              <li key={t.id} className="grid gap-x-4 gap-y-1.5 rounded-xl border bg-card p-4 text-sm sm:grid-cols-[8rem_1fr]">
                <span className="text-muted-foreground">Vaakya said</span>
                <span>{t.aiSaid || "–"}</span>
                <span className="text-muted-foreground">Heard (raw)</span>
                <span>{t.transcriptRaw ? `“${t.transcriptRaw}”` : <em className="text-muted-foreground">silence</em>}</span>
                <span className="text-muted-foreground">Normalized</span>
                <span className="font-mono text-xs">{t.transcriptNorm || "–"}</span>
                <span className="text-muted-foreground">Result</span>
                <span className="flex flex-wrap items-center gap-2">
                  <ScoreChip score={t.verdict} />
                  {t.intent && t.intent !== "answer" && <span className="text-xs">intent: {t.intent.replace("_", " ")}</span>}
                  <span className="text-xs text-muted-foreground">
                    hint level {t.hintLevel} · confidence {t.sttConfidence?.toFixed(2) ?? "–"} · match {t.matchScore?.toFixed(2) ?? "–"}
                    {t.matchedAnswer && ` (${t.matchedAnswer})`} · judged by {t.judgedBy}
                    {t.responseLatencyMs !== null && ` · responded in ${(t.responseLatencyMs / 1000).toFixed(1)} s`}
                  </span>
                </span>
                {t.audioPath && (
                  <>
                    <span className="text-muted-foreground">Recording</span>
                    <audio controls preload="none" src={`/api/audio/${t.audioPath}`} className="h-8 w-full max-w-sm" />
                  </>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-sm">
              <span className="block font-medium">Therapist score</span>
              <select value={score} onChange={(e) => setScore(e.target.value)} className="h-9 rounded-lg border bg-card px-2">
                <option value="">Keep automatic ({attempt.finalScore.replace("_", " ")})</option>
                <option value="correct">Correct</option>
                <option value="partial">Partial</option>
                <option value="incorrect">Incorrect</option>
              </select>
            </label>
            <label className="min-w-64 flex-1 space-y-1 text-sm">
              <span className="block font-medium">Comment</span>
              <Textarea rows={1} className="bg-card" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Optional note for this attempt" />
            </label>
            <Button onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      )}
    </li>
  );
}
