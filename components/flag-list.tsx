"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type FlagView = {
  id: string;
  type: string;
  severity: string;
  message: string;
  transcript: string | null;
  createdAt: string;
  sessionId: string | null;
};

const LABEL: Record<string, string> = {
  red_flag: "Red flag",
  medical_question: "Medical question",
  caregiver_answering: "Caregiver answering",
  missed_streak: "Missed calls",
  accuracy_drop: "Accuracy drop",
  low_audio_quality: "Low audio quality",
};

export function FlagList({ flags, readOnly = false }: { flags: FlagView[]; readOnly?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  if (!flags.length) return <p className="text-sm text-muted-foreground">No flags.</p>;

  async function resolve(id: string) {
    setBusy(id);
    const res = await fetch(`/api/flags/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resolved: true }) });
    setBusy(null);
    if (!res.ok) return void toast.error("Could not resolve flag");
    toast.success("Flag marked resolved");
    router.refresh();
  }

  return (
    <ul className="space-y-3">
      {flags.map((f) => (
        <li
          key={f.id}
          className={cn(
            "flex flex-wrap items-start justify-between gap-3 rounded-xl border-l-4 p-4",
            f.severity === "high" ? "border-danger bg-danger-soft" : f.severity === "medium" ? "border-haldi bg-haldi-soft" : "border-border bg-muted/60",
          )}
        >
          <div className="min-w-0 space-y-1 text-sm">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-base font-semibold">{LABEL[f.type] ?? f.type}</span>
              <span className={cn("inline-block text-xs font-semibold first-letter:uppercase", f.severity === "high" ? "text-danger" : f.severity === "medium" ? "text-haldi-ink" : "text-muted-foreground")}>
                {f.severity} priority
              </span>
              <span className="text-xs text-muted-foreground">{new Date(f.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
            </p>
            <p className="text-[15px]">{f.message}</p>
            {f.transcript && <p className="text-muted-foreground">Heard: “{f.transcript}”</p>}
            {f.sessionId && <Link href={`/sessions/${f.sessionId}`} className="inline-block font-medium text-neel underline underline-offset-4">Open session</Link>}
          </div>
          {!readOnly && (
            <Button size="sm" variant="outline" className="no-print bg-card" disabled={busy === f.id} onClick={() => resolve(f.id)}>
              Mark resolved
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
