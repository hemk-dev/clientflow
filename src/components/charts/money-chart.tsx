"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money } from "@/lib/format";

export type Series = { key: string; label: string; color: string };
type Datum = { label: string } & Record<string, string | number>;

/** Grouped bars on one axis. The legend carries names, and the tooltip carries exact values. */
export function BarsChart({ data, series, currency, height = 260, summary }: { data: Datum[]; series: Series[]; currency?: string; height?: number; summary: string }) {
  const fmt = (v: number, compact = false) => (currency ? money(v, currency, { compact }) : String(v));
  return (
    <figure>
      {series.length > 1 && <figcaption className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">{series.map((s) => <span key={s.key} className="inline-flex items-center gap-2"><span className="size-2.5 rounded-xs" style={{ background: s.color }} />{s.label}</span>)}</figcaption>}
      <div role="img" aria-label={summary} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--input)" }} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} interval="preserveStartEnd" />
            <YAxis tickLine={false} axisLine={false} width={currency ? 58 : 32} allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={(v) => fmt(Number(v), true)} />
            <Tooltip cursor={{ fill: "var(--muted)" }} content={({ active, payload, label }) => active && payload?.length ? (
              <div className="rounded-md border bg-card px-3 py-2 text-sm shadow-lg"><p className="mb-1 font-semibold">{label}</p>{payload.map((p) => { const s = series.find((x) => x.key === p.dataKey); return <p key={String(p.dataKey)} className="flex items-center gap-2"><span className="size-2 rounded-xs" style={{ background: s?.color }} />{s?.label}<span className="ml-auto pl-4 font-semibold tabular-nums">{fmt(Number(p.value))}</span></p>; })}</div>
            ) : null} />
            {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
