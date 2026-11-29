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
    <li className={cn("rounded-xl border bg-card", attempt.finalScore === "needs_review" && !attempt.therapistScore && "border-violet-300")}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full flex-wrap items-center gap-3 p-3 text-left">
        <span className="w-6 text-sm text-muted-foreground tabular-nums">{index}</span>
        <span className="text-2xl" aria-hidden>{attempt.emoji}</span>
        <span className="min-w-32 flex-1 font-medium">{attempt.itemName}</span>
        <span className="text-xs text-muted-foreground">{attempt.exerciseType}</span>
        <span className="text-xs text-muted-foreground">{HINT[attempt.hintLevelReached]}</span>
        <ScoreChip score={attempt.finalScore} />
        {attempt.therapistScore && (
          <span className="text-xs">→ <ScoreChip score={attempt.therapistScore} /> <span className="text-muted-foreground">(therapist)</span></span>
        )}
        <ChevronDown className={cn("size-4 transition", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="space-y-4 border-t p-3">
          <ol className="space-y-3">
            {attempt.turns.map((t) => (
              <li key={t.id} className="grid gap-1 rounded-lg bg-muted/40 p-3 text-sm sm:grid-cols-[8rem_1fr]">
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
              <select value={score} onChange={(e) => setScore(e.target.value)} className="h-9 rounded-md border bg-background px-2">
                <option value="">Keep automatic ({attempt.finalScore.replace("_", " ")})</option>
                <option value="correct">Correct</option>
                <option value="partial">Partial</option>
                <option value="incorrect">Incorrect</option>
              </select>
            </label>
            <label className="min-w-64 flex-1 space-y-1 text-sm">
              <span className="block font-medium">Comment</span>
              <Textarea rows={1} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Optional note for this attempt" />
            </label>
            <Button size="sm" onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      )}
    </li>
  );
}
