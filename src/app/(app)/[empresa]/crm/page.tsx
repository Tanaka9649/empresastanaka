import { notFound } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Settings2, Trash2 } from "lucide-react";
import { addStage, createLead, deleteStage, moveStage, renameStage } from "@/app/actions/crm";
import { ConfirmSubmit, SubmitButton } from "@/components/action-forms";
import { CrmBoard } from "@/components/crm/crm-board";
import { NewLeadForm, StageForm } from "@/components/crm/crm-forms";
import { LeadPanel } from "@/components/crm/lead-panel";
import { Kpi, PageHeader } from "@/components/kpi";
import { CrmFilters } from "@/components/crm/crm-filters";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BRANDS, isBrandSlug } from "@/lib/brands";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getCrmStats, getLead, getLeads, getStages } from "@/lib/data/crm";
import { formatBRL, formatNumber, formatPct } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "CRM" };

export default async function CrmPage({
  params,
  searchParams,
}: {
  params: Promise<{ empresa: string }>;
  searchParams: Promise<{ lead?: string; q?: string; origem?: string }>;
}) {
  const { empresa } = await params;
  if (!isBrandSlug(empresa) || !BRANDS[empresa].hasCrm) notFound(); // Fecha Mais Solar não tem CRM
  const sp = await searchParams;
  const { company } = await getCompanyOr404(empresa);
  const [stages, leads, stats, lead] = await Promise.all([
    getStages(company.id),
    getLeads(company.id, { q: sp.q?.slice(0, 80), origem: sp.origem }),
    getCrmStats(company.id),
    sp.lead ? getLead(company.id, sp.lead) : Promise.resolve(null),
  ]);
  const stageOpts = stages.map((s) => ({ id: s.id, name: s.name, color: s.color, isWon: s.isWon, isLost: s.isLost }));
  const closeHref = (() => {
    const p = new URLSearchParams();
    if (sp.q) p.set("q", sp.q);
    if (sp.origem) p.set("origem", sp.origem);
    const s = p.toString();
    return s ? `?${s}` : `/${empresa}/crm`;
  })();
  const maxReason = Math.max(1, ...stats.motivos.map((m) => m.n));

  return (
    <>
      <PageHeader title="CRM" description="Funil de vendas com entrada automática de leads pelo n8n" />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Leads em aberto" value={formatNumber(stats.abertos)} />
        <Kpi label="Valor em negociação" value={formatBRL(stats.valorAberto)} tone="brand" />
        <Kpi label="Leads novos no mês" value={formatNumber(stats.novosMes)} />
        <Kpi label="Fechado no mês" value={formatBRL(stats.ganhoMes)} />
        <Kpi label="Conversão (90 dias)" value={stats.conversao == null ? "—" : formatPct(stats.conversao)} hint="Ganhos ÷ (ganhos + perdidos)" />
      </section>

      <div className="mb-4 mt-6">
        <CrmFilters />
      </div>

      <details className="group mb-4 rounded-lg border border-border bg-card shadow-sm" open={leads.length === 0 && !sp.q && !sp.origem}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold">
          <Plus className="h-4 w-4 text-brand transition group-open:rotate-45" /> Novo lead
        </summary>
        <div className="border-t border-border p-5">
          <NewLeadForm action={createLead.bind(null, empresa)} stages={stageOpts.filter((s) => !s.isLost)} />
        </div>
      </details>

      <CrmBoard slug={empresa} stages={stageOpts} leads={leads} />

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Motivos de perda</CardTitle>
              <CardDescription>Todos os leads na etapa de perda</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {stats.motivos.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">Nenhum lead perdido ainda.</p>
            ) : (
              <ul className="space-y-2.5">
                {stats.motivos.map((m) => (
                  <li key={m.reason}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span>{m.reason}</span>
                      <span className="num font-semibold">{m.n}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-bad/70" style={{ width: `${(m.n / maxReason) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Settings2 className="h-4 w-4" /> Personalizar funil
              </CardTitle>
              <CardDescription>Renomeie, reordene, mude a cor ou crie etapas. Ganho e perda são fixas.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="space-y-2">
              {stages.map((s, i) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2">
                  <StageForm action={renameStage.bind(null, empresa, s.id)} name={s.name} color={s.color} submit="Salvar" />
                  <div className="flex items-center">
                    <form action={moveStage.bind(null, empresa, s.id, -1)}>
                      <SubmitButton variant="ghost" size="icon" className="h-8 w-8">
                        <ArrowUp className="h-3.5 w-3.5" />
                        <span className="sr-only">Subir</span>
                      </SubmitButton>
                    </form>
                    <form action={moveStage.bind(null, empresa, s.id, 1)}>
                      <SubmitButton variant="ghost" size="icon" className="h-8 w-8">
                        <ArrowDown className="h-3.5 w-3.5" />
                        <span className="sr-only">Descer</span>
                      </SubmitButton>
                    </form>
                    {!s.isWon && !s.isLost && i >= 0 && (
                      <form action={deleteStage.bind(null, empresa, s.id)}>
                        <ConfirmSubmit message={`Excluir a etapa "${s.name}"? Os leads dela vão para a primeira etapa.`} size="icon" className="h-8 w-8">
                          <Trash2 className="h-3.5 w-3.5 text-bad" />
                          <span className="sr-only">Excluir etapa</span>
                        </ConfirmSubmit>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="rounded-md border border-dashed border-border p-2">
              <StageForm action={addStage.bind(null, empresa)} submit="Criar etapa" />
            </div>
          </CardContent>
        </Card>
      </div>

      {lead && <LeadPanel slug={empresa} lead={lead} stages={stageOpts} closeHref={closeHref} />}
    </>
  );
}
