"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ReviewBadge } from "@/components/badges";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CatalogItem, CompletionContent, NamingContent, RepetitionContent, WarmupContent } from "@/lib/types";
import { cn } from "@/lib/utils";

export type PlanValues = {
  warmupEnabled: boolean;
  namingCount: number;
  repetitionCount: number;
  completionCount: number;
  difficulty: number;
  itemIds: string[];
  hintDelaySec: number;
  maxHints: number;
  sessionMaxMinutes: number;
};

function itemLangs(item: CatalogItem): string[] {
  const c = item.content as Partial<NamingContent & CompletionContent & RepetitionContent & WarmupContent>;
  const map = c.accepted ?? c.phrase ?? c.sequence ?? c.prompt ?? {};
  return Object.keys(map).filter((k) => k !== "en");
}

function sampleAnswers(item: CatalogItem): string {
  const c = item.content as Partial<NamingContent>;
  if (!c.accepted) return "";
  return (["kn", "hi", "mr"] as const)
    .map((l) => c.accepted?.[l]?.find((w) => /^[a-z ]+$/i.test(w)))
    .filter(Boolean)
    .join(" · ");
}

export function PlanEditor({ patientId, items, initial }: { patientId: string; items: CatalogItem[]; initial: PlanValues }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [category, setCategory] = useState("all");
  const [difficulty, setDifficulty] = useState(0);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof PlanValues>(k: K, val: PlanValues[K]) => setV((p) => ({ ...p, [k]: val }));

  const pickable = items.filter((i) => i.type !== "warmup");
  const categories = useMemo(() => ["all", ...Array.from(new Set(pickable.map((i) => i.category)))], [pickable]);
  const shown = pickable.filter((i) => (category === "all" || i.category === category) && (!difficulty || i.difficulty === difficulty));
  const toggle = (id: string) => set("itemIds", v.itemIds.includes(id) ? v.itemIds.filter((x) => x !== id) : [...v.itemIds, id]);

  async function save() {
    setSaving(true);
    const res = await fetch(`/api/patients/${patientId}/plan`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) }).catch(() => null);
    setSaving(false);
    if (!res?.ok) return void toast.error("Could not save the plan");
    toast.success("Practice plan saved");
    router.refresh();
  }

  const num = (k: keyof PlanValues, label: string, min: number, max: number, hint?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} type="number" min={min} max={max} value={v[k] as number} onChange={(e) => set(k, Number(e.target.value) as never)} className="w-28" />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );

  return (
    <div className="space-y-6">
      <section className="space-y-5 rounded-2xl border bg-card p-5">
        <div>
          <h2 className="text-lg font-semibold">Session settings</h2>
          <p className="text-sm text-muted-foreground">How long each daily call runs and how much help the coach gives.</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={v.warmupEnabled} onCheckedChange={(c) => set("warmupEnabled", c === true)} /> Start with warm-up (greeting, counting)
        </label>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {num("namingCount", "Naming items", 0, 20)}
          {num("repetitionCount", "Repetition", 0, 10)}
          {num("completionCount", "Completion", 0, 10)}
          {num("hintDelaySec", "Wait before hint (s)", 4, 30)}
          {num("maxHints", "Max hint level", 1, 3, "3 = up to modelling")}
          {num("sessionMaxMinutes", "Max minutes", 3, 30)}
        </div>
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">Auto-pick difficulty (used when no items are chosen)</legend>
          <div className="flex gap-2">
            {[1, 2, 3].map((d) => (
              <button key={d} type="button" aria-pressed={v.difficulty === d} onClick={() => set("difficulty", d)} className={cn("h-9 rounded-full border px-4 text-sm font-medium transition-colors", v.difficulty === d ? "border-neel bg-neel text-white dark:text-neel-deep" : "bg-card hover:bg-accent")}>
                {["Easy", "Medium", "Hard"][d - 1]}
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="space-y-4 rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Items</h2>
            <p className="text-sm text-muted-foreground">
              {v.itemIds.length ? `${v.itemIds.length} chosen. Sessions draw from these first.` : "None chosen: items are picked automatically by difficulty."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 rounded-md border bg-background px-2">
              {categories.map((c) => <option key={c} value={c}>{c === "all" ? "All categories" : c}</option>)}
            </select>
            <select aria-label="Filter by difficulty" value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))} className="h-9 rounded-md border bg-background px-2">
              <option value={0}>All levels</option>
              <option value={1}>Easy</option>
              <option value={2}>Medium</option>
              <option value={3}>Hard</option>
            </select>
            {v.itemIds.length > 0 && <Button size="sm" variant="ghost" onClick={() => set("itemIds", [])}>Clear selection</Button>}
          </div>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i) => {
            const on = v.itemIds.includes(i.id);
            return (
              <li key={i.id}>
                <button type="button" aria-pressed={on} onClick={() => toggle(i.id)} className={cn("flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors", on ? "border-neel bg-neel-soft ring-1 ring-neel" : "hover:bg-accent/60")}>
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted text-3xl leading-none" aria-hidden>{i.imageEmoji}</span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium">{i.englishName}</span>
                      <span className="text-xs text-muted-foreground">{i.type} · L{i.difficulty}</span>
                    </span>
                    {sampleAnswers(i) && <span className="block truncate text-xs text-muted-foreground">{sampleAnswers(i)}</span>}
                    <span className="flex flex-wrap items-center gap-1">
                      {itemLangs(i).map((l) => <span key={l} className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold">{l}</span>)}
                      {i.needsNativeReview && <ReviewBadge />}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="sticky bottom-4 z-10 flex justify-end">
        <Button size="lg" onClick={save} disabled={saving} className="shadow-lg">{saving ? "Saving…" : "Save plan"}</Button>
      </div>
    </div>
  );
}
