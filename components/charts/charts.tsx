"use client";

import { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/*
 * Chart palette, validated with the six-checks validator for both surfaces:
 * light #ffffff: naming #3f51c4, repetition #c4700c, completion #14967f (all PASS)
 * dark  #171c38: naming #7584ec, repetition #cc8020, completion #26a88e (all PASS)
 * Exercise types keep this fixed order. Hint levels are ordinal, so they use one
 * indigo ramp, strongest = no help needed. Axes, grid and tooltips take theme
 * tokens from globals.css; text never wears a series colour.
 */
const LIGHT = {
  naming: "#3f51c4",
  repetition: "#c4700c",
  completion: "#14967f",
  overall: "#2b3990",
  hint: ["#26338a", "#5161c4", "#909bdc", "#c8cef0"],
  surface: "#ffffff",
};
const DARK = {
  naming: "#7584ec",
  repetition: "#cc8020",
  completion: "#26a88e",
  overall: "#8c98f0",
  hint: ["#c8cef0", "#909bdc", "#5a69cc", "#36428f"],
  surface: "#171c38",
};

const query = "(prefers-color-scheme: dark)";
function subscribe(cb: () => void) {
  const m = window.matchMedia(query);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
function usePalette() {
  const dark = useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
  return dark ? DARK : LIGHT;
}

export const SERIES = { naming: LIGHT.naming, repetition: LIGHT.repetition, completion: LIGHT.completion, overall: LIGHT.overall };
const AXIS = { fontSize: 12, tickLine: false, axisLine: false } as const;
const pct = (v: unknown) => (typeof v === "number" ? `${Math.round(v * 100)}%` : "–");
const shortDay = (d: string) => {
  const [, m, day] = d.split("-");
  return `${Number(day)}/${Number(m)}`;
};
const TIP = { fontSize: 13 } as const;

export function Sparkline({ data, label }: { data: { day: string; accuracy: number | null }[]; label: string }) {
  const p = usePalette();
  const has = data.some((d) => d.accuracy !== null);
  if (!has) return <span className="text-sm text-muted-foreground">No practice yet</span>;
  return (
    <div className="h-10 w-28 shrink-0" role="img" aria-label={label}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 5, bottom: 5, left: 5, right: 5 }}>
          <YAxis domain={[0, 1]} hide />
          <Tooltip formatter={(v) => [pct(v), "Accuracy"]} labelFormatter={(l) => shortDay(String(l))} contentStyle={TIP} />
          <XAxis dataKey="day" hide />
          <Line type="monotone" dataKey="accuracy" stroke={p.overall} strokeWidth={2} dot={{ r: 2.5, fill: p.overall, strokeWidth: 0 }} activeDot={{ r: 4, stroke: p.surface, strokeWidth: 2 }} connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

type TrendPoint = { day: string; naming: number | null; repetition: number | null; completion: number | null };

export function AccuracyTrend({ data }: { data: TrendPoint[] }) {
  const p = usePalette();
  return (
    <div className="h-64 w-full" role="img" aria-label="Accuracy by exercise type, last 14 days">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} {...AXIS} />
          <YAxis domain={[0, 1]} tickFormatter={pct} {...AXIS} width={44} />
          <Tooltip formatter={(v, n) => [pct(v), String(n)]} labelFormatter={(l) => shortDay(String(l))} contentStyle={TIP} />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 13 }} />
          {(["naming", "repetition", "completion"] as const).map((k) => (
            <Line key={k} type="monotone" dataKey={k} name={k[0].toUpperCase() + k.slice(1)} stroke={p[k]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: p.surface, fill: p[k] }} activeDot={{ r: 5, strokeWidth: 2, stroke: p.surface }} connectNulls isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

type HintPoint = { day: string; noHint: number; hint1: number; hint2: number; modelled: number };

export function HintBars({ data }: { data: HintPoint[] }) {
  const p = usePalette();
  const keys = [
    ["noHint", "No hint"],
    ["hint1", "Hint 1 (meaning)"],
    ["hint2", "Hint 2 (first sound)"],
    ["modelled", "Modelled"],
  ] as const;
  return (
    <div className="h-64 w-full" role="img" aria-label="Hint level reached per day">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -16 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} {...AXIS} />
          <YAxis allowDecimals={false} {...AXIS} width={40} />
          <Tooltip labelFormatter={(l) => shortDay(String(l))} contentStyle={TIP} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          {keys.map(([k, name], i) => (
            <Bar key={k} dataKey={k} name={name} stackId="h" fill={p.hint[i]} stroke={p.surface} strokeWidth={2} radius={i === keys.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MinutesBars({ data }: { data: { day: string; minutes: number }[] }) {
  const p = usePalette();
  return (
    <div className="h-48 w-full" role="img" aria-label="Practice minutes per day">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} {...AXIS} />
          <YAxis allowDecimals={false} {...AXIS} width={40} />
          <Tooltip formatter={(v) => [`${v} min`, "Practice"]} labelFormatter={(l) => shortDay(String(l))} contentStyle={TIP} />
          <Bar dataKey="minutes" fill={p.overall} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
