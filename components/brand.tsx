import { cn } from "@/lib/utils";

/** Five bars of a spoken syllable: the Vaakya mark. The middle bar is turmeric, the voice in progress. */
export function VaakyaMark({ className, mono = false }: { className?: string; mono?: boolean }) {
  const bars = [
    [2, 11, 6],
    [8, 6, 16],
    [14, 2, 24],
    [20, 7, 14],
    [26, 10, 8],
  ];
  return (
    <svg viewBox="0 0 30 28" className={cn("size-7", className)} aria-hidden>
      {bars.map(([x, y, h], i) => (
        <rect key={x} x={x} y={y} width="3.4" height={h} rx="1.7" fill={i === 2 && !mono ? "var(--haldi)" : "currentColor"} />
      ))}
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-xl font-semibold tracking-tight", className)}>
      <VaakyaMark />
      <span>
        Vaakya<span className="opacity-60">.ai</span>
      </span>
    </span>
  );
}

/** Initials disc for a person. Deterministic tint from the name so a patient keeps their colour. */
export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const tints = [
    "bg-neel-soft text-neel",
    "bg-haldi-soft text-haldi-ink",
    "bg-ok-soft text-ok",
    "bg-review-soft text-review",
    "bg-info-soft text-info",
  ];
  const tint = tints[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % tints.length];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold",
        size === "lg" ? "size-16 text-2xl" : "size-10 text-sm",
        tint,
      )}
    >
      {initials}
    </span>
  );
}
