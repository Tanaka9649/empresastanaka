"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useIsDark } from "@/components/theme-toggle";
import { BRANDS, type BrandSlug } from "@/lib/brands";
import { formatBRL, formatBRLCompact } from "@/lib/format";

export function MetaDailyChart({ slug, data }: { slug: BrandSlug; data: { date: string; spend: number; leads: number; cpl: number | null }[] }) {
  const dark = useIsDark();
  const grid = dark ? "#232c3c" : "#e2e6ec";
  const axis = dark ? "#94a0b4" : "#5b6576";
  const color = dark ? BRANDS[slug].colorDark : BRANDS[slug].color;
  const line = dark ? "#fbbf24" : "#b45309";
  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={grid} />
          <XAxis dataKey="date" tickFormatter={(d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
          <YAxis yAxisId="l" tickFormatter={(v) => formatBRLCompact(v)} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
          <YAxis yAxisId="r" orientation="right" allowDecimals={false} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
          <Tooltip
            contentStyle={{ background: dark ? "#111722" : "#fff", border: `1px solid ${grid}`, borderRadius: 8, fontSize: 12, color: dark ? "#e6e9ef" : "#0f172a" }}
            labelFormatter={(d) => `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}/${String(d).slice(0, 4)}`}
            formatter={(v, name) => (name === "Leads" ? [String(v), name] : [formatBRL(Number(v)), name])}
          />
          <Legend iconType="circle" iconSize={8} formatter={(v) => <span style={{ color: axis, fontSize: 12 }}>{v}</span>} />
          <Bar yAxisId="l" dataKey="spend" name="Investimento" fill={color} radius={[3, 3, 0, 0]} maxBarSize={22} />
          <Line yAxisId="r" dataKey="leads" name="Leads" stroke={line} strokeWidth={2} dot={false} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
