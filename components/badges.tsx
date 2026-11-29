import { AlertTriangle, CheckCircle2, Clock, PhoneMissed, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { LANG_LABEL, type Lang } from "@/lib/types";

export function LangChips({ langs, preferred }: { langs: string[]; preferred?: string }) {
  return (
    <div className="flex flex-wrap gap-1">
      {langs.map((l) => (
        <span
          key={l}
          title={LANG_LABEL[l as Lang] ?? l}
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs font-medium uppercase",
            l === preferred ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground",
          )}
        >
          {l}
          {l === preferred && <span className="sr-only"> (preferred)</span>}
        </span>
      ))}
    </div>
  );
}

const SCORE_STYLE: Record<string, string> = {
  correct: "bg-emerald-50 text-emerald-800 border-emerald-200",
  partial: "bg-amber-50 text-amber-800 border-amber-200",
  incorrect: "bg-rose-50 text-rose-800 border-rose-200",
  needs_review: "bg-violet-50 text-violet-800 border-violet-200",
  skipped: "bg-muted text-muted-foreground",
  unclear: "bg-violet-50 text-violet-800 border-violet-200",
  silence: "bg-muted text-muted-foreground",
  meta: "bg-sky-50 text-sky-800 border-sky-200",
};

export function ScoreChip({ score }: { score: string }) {
  return (
    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-xs font-medium", SCORE_STYLE[score] ?? "bg-muted")}>
      {score.replace("_", " ")}
    </span>
  );
}

export function TodayStatus({ status }: { status: string }) {
  const map = {
    completed: { icon: CheckCircle2, label: "Completed", cls: "text-emerald-700" },
    missed: { icon: PhoneMissed, label: "Missed", cls: "text-rose-700" },
    not_yet: { icon: Clock, label: "Not yet", cls: "text-muted-foreground" },
    in_progress: { icon: Loader2, label: "In call", cls: "text-sky-700" },
    alert: { icon: AlertTriangle, label: "Alert", cls: "text-red-700 font-semibold" },
  } as const;
  const s = map[status as keyof typeof map] ?? map.not_yet;
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", s.cls)}>
      <Icon className="size-4" aria-hidden /> {s.label}
    </span>
  );
}

export function ReviewBadge() {
  return (
    <span title="Translations not yet reviewed by a native speaker" className="rounded border border-dashed border-amber-400 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
      translation not yet reviewed
    </span>
  );
}
