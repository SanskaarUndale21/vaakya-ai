import { AlertTriangle, CheckCircle2, Clock, PhoneMissed, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { LANG_LABEL, type Lang } from "@/lib/types";

/** Each language in its own script: the patient's languages read the way the family reads them. */
const NATIVE: Record<string, string> = { kn: "ಕನ್ನಡ", hi: "हिंदी", mr: "मराठी", en: "English" };

export function LangChips({ langs, preferred }: { langs: string[]; preferred?: string }) {
  const ordered = [...langs].sort((a, b) => (a === preferred ? -1 : b === preferred ? 1 : 0));
  return (
    <div className="flex flex-wrap gap-1">
      {ordered.map((l) => (
        <span
          key={l}
          title={`${LANG_LABEL[l as Lang] ?? l}${l === preferred ? ", preferred" : ""}`}
          className={cn(
            "inline-flex h-6 items-center rounded-md px-2 text-[13px] leading-none font-medium",
            l === preferred ? "bg-neel text-white dark:text-neel-deep" : "bg-muted text-muted-foreground",
          )}
        >
          {NATIVE[l] ?? l}
          <span className="sr-only"> ({LANG_LABEL[l as Lang] ?? l}{l === preferred ? ", preferred" : ""})</span>
        </span>
      ))}
    </div>
  );
}

const SCORE_STYLE: Record<string, string> = {
  correct: "bg-ok-soft text-ok",
  partial: "bg-warn-soft text-warn",
  incorrect: "bg-danger-soft text-danger",
  needs_review: "bg-review-soft text-review",
  skipped: "bg-muted text-muted-foreground",
  unclear: "bg-review-soft text-review",
  silence: "bg-muted text-muted-foreground",
  meta: "bg-info-soft text-info",
};

const SCORE_DOT: Record<string, string> = {
  correct: "bg-ok",
  partial: "bg-warn",
  incorrect: "bg-danger",
  needs_review: "bg-review",
  unclear: "bg-review",
  meta: "bg-info",
};

export function ScoreChip({ score }: { score: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold capitalize", SCORE_STYLE[score] ?? "bg-muted")}>
      <span aria-hidden className={cn("size-1.5 rounded-full", SCORE_DOT[score] ?? "bg-muted-foreground/60")} />
      {score.replace("_", " ")}
    </span>
  );
}

export function TodayStatus({ status }: { status: string }) {
  const map = {
    completed: { icon: CheckCircle2, label: "Completed", cls: "bg-ok-soft text-ok" },
    missed: { icon: PhoneMissed, label: "Missed", cls: "bg-danger-soft text-danger" },
    not_yet: { icon: Clock, label: "Not yet", cls: "bg-muted text-muted-foreground" },
    in_progress: { icon: Loader2, label: "In call", cls: "bg-info-soft text-info" },
    alert: { icon: AlertTriangle, label: "Alert", cls: "bg-danger text-white dark:text-neel-deep" },
  } as const;
  const s = map[status as keyof typeof map] ?? map.not_yet;
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full pr-3 pl-2 text-sm font-medium whitespace-nowrap", s.cls)}>
      <Icon className={cn("size-4", status === "in_progress" && "animate-spin")} aria-hidden /> {s.label}
    </span>
  );
}

export function ReviewBadge() {
  return (
    <span title="Translations not yet reviewed by a native speaker" className="rounded-md border border-dashed border-haldi px-1.5 py-0.5 text-[11px] font-medium text-haldi-ink">
      translation not yet reviewed
    </span>
  );
}

const SESSION_STATUS: Record<string, [string, string]> = {
  completed: ["Completed", "bg-ok-soft text-ok"],
  ended_early: ["Ended early", "bg-warn-soft text-warn"],
  missed: ["Missed", "bg-muted text-muted-foreground"],
  red_flag: ["Red flag", "bg-danger-soft text-danger"],
  in_progress: ["In progress", "bg-info-soft text-info"],
};

export function SessionStatus({ status }: { status: string }) {
  const [label, cls] = SESSION_STATUS[status] ?? [status.replace("_", " "), "bg-muted text-muted-foreground"];
  return <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap", cls)}>{label}</span>;
}
