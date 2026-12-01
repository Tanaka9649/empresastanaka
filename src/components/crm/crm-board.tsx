"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { MessageSquare, UserCheck } from "lucide-react";
import { moveLeads } from "@/app/actions/crm";
import { KanbanBoard } from "@/components/kanban";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";
import type { CrmLead } from "@/lib/data/crm";
import { formatBRL } from "@/lib/format";
import { LEAD_SOURCE_LABEL, LOST_REASONS } from "@/lib/labels";

type Stage = { id: number; name: string; color: string | null; isWon: boolean; isLost: boolean };

function daysSince(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? "hoje" : d === 1 ? "1 dia" : `${d} dias`;
}

export function CrmBoard({ slug, stages, leads }: { slug: string; stages: Stage[]; leads: CrmLead[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [asking, setAsking] = useState<string | null>(null);
  const [reason, setReason] = useState(LOST_REASONS[0]);
  const [detail, setDetail] = useState("");
  const resolver = useRef<((v: string | null) => void) | null>(null);

  function askReason(leadName: string) {
    setAsking(leadName);
    setReason(LOST_REASONS[0]);
    setDetail("");
    return new Promise<string | null>((resolve) => (resolver.current = resolve));
  }
  function answer(v: string | null) {
    resolver.current?.(v);
    resolver.current = null;
    setAsking(null);
  }

  return (
    <>
      <KanbanBoard
        columns={stages.map((s) => ({
          id: String(s.id),
          title: s.name,
          color: s.color,
          accent: s.isWon ? "ok" : s.isLost ? "bad" : undefined,
        }))}
        items={leads}
        columnOf={(l) => String(l.stageId ?? stages[0]?.id)}
        headerExtra={(_, list) => {
          const total = list.reduce((a, l) => a + (l.estimatedValue ?? 0), 0);
          return total > 0 ? <span className="num text-[11px] font-medium text-muted-foreground">{formatBRL(total)}</span> : null;
        }}
        renderCard={(l) => (
          <>
            <div className="flex items-start justify-between gap-2">
              <p className="text-[13px] font-medium leading-snug">{l.name}</p>
              {l.convertedClientId && <UserCheck className="h-4 w-4 shrink-0 text-ok" aria-label="Convertido em cliente" />}
            </div>
            {l.companyName && <p className="truncate text-[11px] text-muted-foreground">{l.companyName}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {l.estimatedValue ? <span className="num text-xs font-semibold text-brand">{formatBRL(l.estimatedValue)}</span> : null}
              <Badge>{LEAD_SOURCE_LABEL[l.source] ?? l.source}</Badge>
              {l.interactionsCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <MessageSquare className="h-3 w-3" /> {l.interactionsCount}
                </span>
              )}
              <span className="text-[11px] text-muted-foreground">{daysSince(l.updatedAt)}</span>
            </div>
            {l.lostReason && stages.find((s) => s.id === l.stageId)?.isLost && <p className="mt-1.5 text-[11px] text-bad">{l.lostReason}</p>}
          </>
        )}
        onCardOpen={(l) => {
          const p = new URLSearchParams(params.toString());
          p.set("lead", l.id);
          router.push(`${pathname}?${p.toString()}`, { scroll: false });
        }}
        onMove={async (col, ids, movedId, from) => {
          const stage = stages.find((s) => String(s.id) === col);
          let lostReason: string | undefined;
          if (stage?.isLost && col !== from) {
            const lead = leads.find((l) => l.id === movedId);
            const r = await askReason(lead?.name ?? "lead");
            if (!r) return false;
            lostReason = r;
          }
          await moveLeads(slug, Number(col), ids, movedId, lostReason);
        }}
        emptyText="Nenhum lead nesta etapa"
      />

      {asking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-label="Motivo da perda">
          <div className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-xl">
            <h3 className="text-sm font-semibold">Por que perdemos {asking}?</h3>
            <p className="mt-1 text-xs text-muted-foreground">O motivo entra no relatório de perdas do funil.</p>
            <div className="mt-4 space-y-3">
              <Select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motivo">
                {LOST_REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
              <Textarea rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Detalhe (opcional)" />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => answer(null)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={() => answer(detail.trim() ? `${reason}: ${detail.trim()}` : reason)}>
                Marcar como perdido
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
