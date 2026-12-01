import Link from "next/link";
import type { ClientHealth, HealthStatus } from "@/lib/data/health";
import { cn } from "@/lib/utils";

const LABEL: Record<HealthStatus, string> = { verde: "Saudável", amarelo: "Atenção", vermelho: "Crítico" };
const DOT: Record<HealthStatus, string> = { verde: "bg-ok", amarelo: "bg-warn", vermelho: "bg-bad" };
const TEXT: Record<HealthStatus, string> = { verde: "text-ok", amarelo: "text-warn", vermelho: "text-bad" };

export function HealthDot({ status, className }: { status: HealthStatus; className?: string }) {
  return <span className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", DOT[status], className)} aria-hidden />;
}

export function HealthBadge({ status, manual }: { status: HealthStatus; manual?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", TEXT[status])}>
      <HealthDot status={status} />
      {LABEL[status]}
      {manual && <span className="text-[10px] font-normal text-muted-foreground">(manual)</span>}
    </span>
  );
}

export function HealthSummary({ counts }: { counts: Record<HealthStatus, number> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
      {(["verde", "amarelo", "vermelho"] as HealthStatus[]).map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <HealthDot status={s} />
          <span className="num font-semibold">{counts[s]}</span>
          <span className="text-muted-foreground">{LABEL[s]}</span>
        </span>
      ))}
    </div>
  );
}

export function HealthList({ items, showCompany, limit }: { items: ClientHealth[]; showCompany?: boolean; limit?: number }) {
  const rank: Record<HealthStatus, number> = { vermelho: 0, amarelo: 1, verde: 2 };
  const sorted = [...items].sort((a, b) => rank[a.status] - rank[b.status] || a.clientName.localeCompare(b.clientName));
  const shown = limit ? sorted.slice(0, limit) : sorted;
  if (!shown.length) return <p className="py-6 text-center text-xs text-muted-foreground">Nenhum cliente ativo ainda.</p>;
  return (
    <ul className="divide-y divide-border">
      {shown.map((h) => (
        <li key={h.clientId}>
          <Link
            href={`/${h.companySlug}/clientes/${h.clientId}`}
            className="flex items-start gap-3 rounded-md px-2 py-2.5 transition hover:bg-muted"
          >
            <HealthDot status={h.status} className="mt-1" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {h.clientName}
                {showCompany && <span className="ml-2 text-xs font-normal text-muted-foreground">{h.companyName}</span>}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {h.manual
                  ? `Ajuste manual: ${h.manual.reason ?? "sem justificativa"}`
                  : h.reasons.length
                    ? h.reasons.map((r) => r.text).join(" · ")
                    : "Tudo em dia"}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
