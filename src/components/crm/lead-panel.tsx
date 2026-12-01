import Link from "next/link";
import { ExternalLink, MessageCircle, Trash2, UserCheck, X } from "lucide-react";
import { addInteraction, convertLead, deleteLead, updateLead } from "@/app/actions/crm";
import { ConfirmSubmit, SubmitButton } from "@/components/action-forms";
import { CommentForm } from "@/components/projects/task-forms";
import { Badge } from "@/components/ui/badge";
import type { schema } from "@/lib/db";
import { LEAD_SOURCE_LABEL } from "@/lib/labels";
import { EditLeadForm } from "./crm-forms";

type Lead = typeof schema.crmLeads.$inferSelect;
type Stage = { id: number; name: string; isLost: boolean; isWon: boolean };

const dt = (iso: string | Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );

function waLink(phone: string | null) {
  if (!phone) return null;
  let d = phone.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 12 ? `https://wa.me/${d}` : null;
}

export function LeadPanel({ slug, lead, stages, closeHref }: { slug: string; lead: Lead; stages: Stage[]; closeHref: string }) {
  const stage = stages.find((s) => s.id === lead.stageId);
  const wa = waLink(lead.phone);
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <Link href={closeHref} scroll={false} aria-label="Fechar lead" className="absolute inset-0 bg-black/40" />
      <aside role="dialog" aria-label={lead.name} className="relative flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-border bg-background shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-background/95 px-6 py-3 backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            {stage && <Badge tone={stage.isWon ? "ok" : stage.isLost ? "bad" : "brand"}>{stage.name}</Badge>}
            <Badge>{LEAD_SOURCE_LABEL[lead.source] ?? lead.source}</Badge>
            {lead.isDemo && <Badge>Demonstração</Badge>}
          </div>
          <div className="flex items-center gap-1">
            <form action={deleteLead.bind(null, slug, lead.id)}>
              <ConfirmSubmit message="Excluir este lead?" size="icon" className="h-8 w-8">
                <Trash2 className="h-4 w-4 text-bad" />
                <span className="sr-only">Excluir lead</span>
              </ConfirmSubmit>
            </form>
            <Link href={closeHref} scroll={false} className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted" aria-label="Fechar">
              <X className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="space-y-8 px-6 py-6">
          <div>
            <h2 className="text-lg font-semibold">{lead.name}</h2>
            <p className="text-sm text-muted-foreground">{[lead.companyName, lead.city].filter(Boolean).join(" · ") || "—"}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-muted"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Abrir WhatsApp
                </a>
              )}
              {lead.convertedClientId ? (
                <Link
                  href={`/${slug}/clientes/${lead.convertedClientId}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ok/10 px-3 text-xs font-medium text-ok hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Ver cliente
                </Link>
              ) : (
                <form action={convertLead.bind(null, slug, lead.id)}>
                  <SubmitButton size="sm">
                    <UserCheck className="h-4 w-4" /> Converter em cliente
                  </SubmitButton>
                </form>
              )}
            </div>
          </div>

          <EditLeadForm
            key={lead.updatedAt.toISOString()}
            action={updateLead.bind(null, slug, lead.id)}
            stages={stages}
            v={{
              name: lead.name,
              companyName: lead.companyName,
              phone: lead.phone,
              email: lead.email,
              city: lead.city,
              source: lead.source,
              estimatedValue: lead.estimatedValue,
              stageId: lead.stageId,
              lostReason: lead.lostReason,
              notes: lead.notes,
            }}
          />

          <section>
            <h3 className="mb-3 text-sm font-semibold">Histórico de interações</h3>
            <CommentForm action={addInteraction.bind(null, slug, lead.id)} button="Registrar" placeholder="Ex.: Liguei, pediu proposta até sexta" />
            {(lead.interactions ?? []).length > 0 && (
              <ol className="mt-4 space-y-3 border-l border-border pl-4">
                {[...lead.interactions].reverse().map((it, i) => (
                  <li key={`${it.at}-${i}`} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand" />
                    <p className="text-[11px] text-muted-foreground">{dt(it.at)}</p>
                    <p className="whitespace-pre-wrap text-sm">{it.text}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {lead.rawPayload != null && (
            <details className="rounded-md border border-border">
              <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-muted-foreground">Dados recebidos pelo webhook</summary>
              <pre className="max-h-64 overflow-auto px-3 pb-3 text-[11px]">{JSON.stringify(lead.rawPayload, null, 2)}</pre>
            </details>
          )}
        </div>
      </aside>
    </div>
  );
}
