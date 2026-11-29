"use client";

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
 * Chart palette (validated reference palette, light surface):
 * exercise types use categorical slots 1-3 in fixed order; hint levels are
 * ordinal so they use one teal hue, dark (no help) to light (modelled).
 * Text stays in text inks; legends + tooltips mean identity is never colour-only.
 */
export const SERIES = { naming: "#257de0", repetition: "#f47230", completion: "#00b894", overall: "#1f5f5b" };
const HINT_RAMP = ["#1f5f5b", "#3f8f87", "#7dbdb4", "#c3e3dd"];
const AXIS = { stroke: "#a3a3a3", fontSize: 12, tickLine: false, axisLine: false } as const;
const pct = (v: unknown) => (typeof v === "number" ? `${Math.round(v * 100)}%` : "–");
const shortDay = (d: string) => {
  const [, m, day] = d.split("-");
  return `${Number(day)}/${Number(m)}`;
};

export function Sparkline({ data, label }: { data: { day: string; accuracy: number | null }[]; label: string }) {
  const has = data.some((d) => d.accuracy !== null);
  if (!has) return <span className="text-xs text-muted-foreground">No data</span>;
  return (
    <div className="h-9 w-32" role="img" aria-label={label}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 4, bottom: 4, left: 4, right: 4 }}>
          <YAxis domain={[0, 1]} hide />
          <Tooltip
            formatter={(v) => [pct(v), "Accuracy"]}
            labelFormatter={(l) => shortDay(String(l))}
            contentStyle={{ fontSize: 12, borderRadius: 8 }}
          />
          <XAxis dataKey="day" hide />
          <Line type="monotone" dataKey="accuracy" stroke={SERIES.overall} strokeWidth={2} dot={{ r: 2.5 }} connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

type TrendPoint = { day: string; naming: number | null; repetition: number | null; completion: number | null };

export function AccuracyTrend({ data }: { data: TrendPoint[] }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Accuracy by exercise type, last 14 days">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="#ececec" />
          <XAxis dataKey="day" tickFormatter={shortDay} {...AXIS} />
          <YAxis domain={[0, 1]} tickFormatter={pct} {...AXIS} width={44} />
          <Tooltip formatter={(v, n) => [pct(v), String(n)]} labelFormatter={(l) => shortDay(String(l))} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "#525252" }} />
          {(["naming", "repetition", "completion"] as const).map((k) => (
            <Line key={k} type="monotone" dataKey={k} name={k[0].toUpperCase() + k.slice(1)} stroke={SERIES[k]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "#fff" }} connectNulls isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

type HintPoint = { day: string; noHint: number; hint1: number; hint2: number; modelled: number };

export function HintBars({ data }: { data: HintPoint[] }) {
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
          <CartesianGrid vertical={false} stroke="#ececec" />
          <XAxis dataKey="day" tickFormatter={shortDay} {...AXIS} />
          <YAxis allowDecimals={false} {...AXIS} width={40} />
          <Tooltip labelFormatter={(l) => shortDay(String(l))} contentStyle={{ fontSize: 12, borderRadius: 8 }} cursor={{ fill: "#f5f5f5" }} />
          <Legend wrapperStyle={{ fontSize: 12, color: "#525252" }} />
          {keys.map(([k, name], i) => (
            <Bar key={k} dataKey={k} name={name} stackId="h" fill={HINT_RAMP[i]} stroke="#ffffff" strokeWidth={2} radius={i === keys.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MinutesBars({ data }: { data: { day: string; minutes: number }[] }) {
  return (
    <div className="h-48 w-full" role="img" aria-label="Practice minutes per day">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="#ececec" />
          <XAxis dataKey="day" tickFormatter={shortDay} {...AXIS} />
          <YAxis allowDecimals={false} {...AXIS} width={40} />
          <Tooltip formatter={(v) => [`${v} min`, "Practice"]} labelFormatter={(l) => shortDay(String(l))} contentStyle={{ fontSize: 12, borderRadius: 8 }} cursor={{ fill: "#f5f5f5" }} />
          <Bar dataKey="minutes" fill={SERIES.overall} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
