"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useIsDark } from "@/components/theme-toggle";
import { BRANDS, type BrandSlug } from "@/lib/brands";
import { formatBRL, formatBRLCompact, monthLabel } from "@/lib/format";

type Point = { month: string; [k: string]: number | string };

export function RevenueChart({ data, slugs, height = 260 }: { data: Point[]; slugs: BrandSlug[]; height?: number }) {
  const dark = useIsDark();
  const grid = dark ? "#232c3c" : "#e2e6ec";
  const axis = dark ? "#94a0b4" : "#5b6576";
  const hasData = data.some((d) => slugs.some((s) => Number(d[s] ?? 0) > 0));

  if (!hasData) {
    return (
      <div className="flex items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground" style={{ height }}>
        Sem pagamentos registrados ainda. Cadastre clientes e lançamentos para ver a evolução.
      </div>
    );
  }

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={grid} />
          <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v) => formatBRLCompact(v)} tick={{ fill: axis, fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
          <Tooltip
            cursor={{ fill: dark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.04)" }}
            contentStyle={{
              background: dark ? "#111722" : "#ffffff",
              border: `1px solid ${grid}`,
              borderRadius: 8,
              fontSize: 12,
              color: dark ? "#e6e9ef" : "#0f172a",
            }}
            labelFormatter={(l) => monthLabel(String(l))}
            formatter={(v, name) => [formatBRL(Number(v)), BRANDS[name as BrandSlug]?.name ?? String(name)]}
          />
          {slugs.length > 1 && (
            <Legend formatter={(v) => <span style={{ color: axis, fontSize: 12 }}>{BRANDS[v as BrandSlug]?.name ?? v}</span>} iconType="circle" iconSize={8} />
          )}
          {slugs.map((s, i) => (
            <Bar
              key={s}
              dataKey={s}
              stackId="a"
              fill={slugs.length > 1 ? BRANDS[s].chart[dark ? 1 : 0] : dark ? BRANDS[s].colorDark : BRANDS[s].color}
              radius={i === slugs.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              maxBarSize={36}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
