"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, XAxis, YAxis } from "recharts";
import { useIsDark } from "@/components/theme-toggle";
import { BRANDS, type BrandSlug } from "@/lib/brands";
import { formatBRLCompact } from "@/lib/format";

/**
 * Gráfico de tamanho fixo para os slides (1280×720). Sem ResponsiveContainer: assim ele
 * também aparece certo no PDF, onde a cópia de impressão fica escondida até a hora de imprimir.
 */
export function SlideDailyChart({
  slug,
  data,
  barLabel,
  lineLabel,
  width = 1150,
  height = 430,
}: {
  slug: BrandSlug;
  data: { date: string; bar: number; line: number }[];
  barLabel: string;
  lineLabel: string;
  width?: number;
  height?: number;
}) {
  const dark = useIsDark();
  const grid = dark ? "#232c3c" : "#e2e6ec";
  const axis = dark ? "#94a0b4" : "#5b6576";
  const color = dark ? BRANDS[slug].colorDark : BRANDS[slug].color;
  const line = dark ? "#fbbf24" : "#b45309";
  return (
    <ComposedChart width={width} height={height} data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke={grid} />
      <XAxis dataKey="date" tickFormatter={(d) => `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}`} tick={{ fill: axis, fontSize: 15 }} axisLine={false} tickLine={false} minTickGap={24} />
      <YAxis yAxisId="l" tickFormatter={(v) => formatBRLCompact(v)} tick={{ fill: axis, fontSize: 15 }} axisLine={false} tickLine={false} width={90} />
      <YAxis yAxisId="r" orientation="right" allowDecimals={false} tick={{ fill: axis, fontSize: 15 }} axisLine={false} tickLine={false} width={48} />
      <Legend iconType="circle" iconSize={10} formatter={(v) => <span style={{ color: axis, fontSize: 16 }}>{v}</span>} />
      <Bar yAxisId="l" dataKey="bar" name={barLabel} fill={color} radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
      <Line yAxisId="r" dataKey="line" name={lineLabel} stroke={line} strokeWidth={3} dot={false} type="monotone" isAnimationActive={false} />
    </ComposedChart>
  );
}
