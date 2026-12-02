import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Variação contra o período anterior. invert = true quando subir é ruim (custos) */
export function Delta({ cur, prev, invert }: { cur: number | null; prev: number | null; invert?: boolean }) {
  if (cur == null || prev == null || prev === 0) return null;
  const d = cur / prev - 1;
  if (!Number.isFinite(d) || Math.abs(d) < 0.005) return <span className="text-[11px] text-muted-foreground">= período anterior</span>;
  const good = invert ? d < 0 : d > 0;
  const Icon = d > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-[11px] font-medium", good ? "text-ok" : "text-bad")}>
      <Icon className="h-3 w-3" />
      {Math.abs(d * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% vs anterior
    </span>
  );
}

export function Metric({
  label,
  value,
  delta,
  hint,
  strong,
}: {
  label: string;
  value: string;
  delta?: React.ReactNode;
  hint?: string;
  strong?: boolean;
}) {
  return (
    <div className={cn("rounded-lg border border-border bg-card p-4 shadow-sm", strong && "border-brand/40")}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={cn("num mt-1.5 text-xl font-semibold tracking-tight", strong && "text-brand")}>{value}</p>
      <div className="mt-1 min-h-[16px]">{delta ?? (hint ? <span className="text-[11px] text-muted-foreground">{hint}</span> : null)}</div>
    </div>
  );
}

export function BarList({ items, format = (n) => String(n), empty = "Sem dados no período." }: {
  items: { label: string; count: number; pct: number; extra?: string }[];
  format?: (n: number) => string;
  empty?: string;
}) {
  if (!items.length) return <p className="py-4 text-center text-xs text-muted-foreground">{empty}</p>;
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
            <span className="truncate">{i.label}</span>
            <span className="num shrink-0 text-muted-foreground">
              <span className="font-semibold text-foreground">{format(i.count)}</span> · {(i.pct * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
              {i.extra ? ` · ${i.extra}` : ""}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (i.count / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function NoData({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-card px-6 py-10 text-center">
      <p className="text-sm font-semibold">{title}</p>
      <div className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}

export const fmtPct = (v: number | null, digits = 2) => (v == null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: digits })}%`);
export const fmtNum = (v: number | null, digits = 0) => (v == null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: digits }));
