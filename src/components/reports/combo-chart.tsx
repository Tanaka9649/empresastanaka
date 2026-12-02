"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useIsDark } from "@/components/theme-toggle";
import { BRANDS, type BrandSlug } from "@/lib/brands";
import { formatBRL, formatBRLCompact, monthLabel } from "@/lib/format";

type Series = { key: string; name: string; money?: boolean };

/** Barras (valor principal) + linha opcional (eixo direito), por dia ou por mês */
export function ComboChart({
  slug,
  data,
  x,
  xKind,
  bar,
  line,
  height = 260,
}: {
  slug: BrandSlug;
  data: Record<string, number | string | null>[];
  x: string;
  xKind: "day" | "month";
  bar: Series;
  line?: Series;
  height?: number;
}) {
  const dark = useIsDark();
  const grid = dark ? "#232c3c" : "#e2e6ec";
  const axis = dark ? "#94a0b4" : "#5b6576";
  const color = dark ? BRANDS[slug].colorDark : BRANDS[slug].color;
  const lineColor = dark ? "#fbbf24" : "#b45309";
  const fx = (v: unknown) => {
    const s = String(v);
    return xKind === "month" ? monthLabel(s) : `${s.slice(8, 10)}/${s.slice(5, 7)}`;
  };
  const fmt = (money?: boolean) => (v: number) => (money ? formatBRLCompact(v) : v.toLocaleString("pt-BR"));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={grid} />
          <XAxis dataKey={x} tickFormatter={fx} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={14} />
          <YAxis yAxisId="l" tickFormatter={fmt(bar.money)} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
          {line && <YAxis yAxisId="r" orientation="right" tickFormatter={fmt(line.money)} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />}
          <Tooltip
            contentStyle={{ background: dark ? "#111722" : "#fff", border: `1px solid ${grid}`, borderRadius: 8, fontSize: 12, color: dark ? "#e6e9ef" : "#0f172a" }}
            labelFormatter={fx}
            formatter={(v, name) => {
              const s = [bar, line].find((q) => q?.name === name);
              return [s?.money ? formatBRL(Number(v)) : Number(v).toLocaleString("pt-BR"), name];
            }}
          />
          {line && <Legend iconType="circle" iconSize={8} formatter={(v) => <span style={{ color: axis, fontSize: 12 }}>{v}</span>} />}
          <Bar yAxisId="l" dataKey={bar.key} name={bar.name} fill={color} radius={[3, 3, 0, 0]} maxBarSize={xKind === "month" ? 40 : 22} />
          {line && <Line yAxisId="r" dataKey={line.key} name={line.name} stroke={lineColor} strokeWidth={2} dot={false} type="monotone" />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
