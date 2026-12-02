import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MetaDailyChart } from "@/components/reports/meta-chart";
import { Delta, Metric, NoData, fmtNum, fmtPct } from "@/components/reports/bits";
import type { BrandSlug } from "@/lib/brands";
import { getMetaReport } from "@/lib/data/meta";
import { formatBRL, formatDate } from "@/lib/format";
import type { Period } from "@/lib/period";

const brl = (v: number | null) => (v == null ? "—" : formatBRL(v));

export async function MetaTab({ slug, clientId, period, hasAccount }: { slug: BrandSlug; clientId: string; period: Period; hasAccount: boolean }) {
  const r = await getMetaReport(clientId, period);
  const c = r.current;
  const p = r.previous;
  const isRino = slug === "realce";

  if (!r.lastSync) {
    return (
      <NoData title="Ainda não chegaram métricas do Meta Ads para este cliente">
        {hasAccount
          ? "A conta de anúncios já está cadastrada. Assim que o fluxo do n8n enviar os dados para /api/webhooks/meta-metrics, os números aparecem aqui."
          : "Cadastre o ID da conta de anúncios (act_…) na aba Visão geral, em Dados e contrato › Integrações, e configure o fluxo do n8n para /api/webhooks/meta-metrics."}
      </NoData>
    );
  }

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Metric label="Investimento" value={brl(c.spend)} strong delta={<Delta cur={c.spend} prev={p.spend} invert />} />
        <Metric label="Leads" value={fmtNum(c.leads)} delta={<Delta cur={c.leads} prev={p.leads} />} />
        <Metric label="CPL (custo por lead)" value={brl(c.cpl)} delta={<Delta cur={c.cpl} prev={p.cpl} invert />} />
        {isRino ? (
          <>
            <Metric label="Consultas agendadas" value={fmtNum(c.appointments)} delta={<Delta cur={c.appointments} prev={p.appointments} />} />
            <Metric label="Custo por consulta" value={brl(c.costPerAppointment)} delta={<Delta cur={c.costPerAppointment} prev={p.costPerAppointment} invert />} />
            <Metric label="Cirurgias fechadas" value={fmtNum(c.conversions)} delta={<Delta cur={c.conversions} prev={p.conversions} />} />
            <Metric label="CPA (custo por cirurgia)" value={brl(c.cpa)} delta={<Delta cur={c.cpa} prev={p.cpa} invert />} />
            <Metric
              label="ROI / ROAS"
              value={c.roi == null ? "—" : fmtPct(c.roi, 0)}
              hint={c.roas == null ? "Envie a receita das cirurgias para calcular" : `ROAS ${fmtNum(c.roas, 1)}x`}
            />
          </>
        ) : (
          <Metric label="CPA (custo por venda)" value={brl(c.cpa)} delta={<Delta cur={c.cpa} prev={p.cpa} invert />} hint={c.conversions ? undefined : "Sem vendas informadas"} />
        )}
        <Metric label="Campanhas ativas" value={fmtNum(r.activeCampaigns)} hint={`Atualizado até ${formatDate(r.lastSync)}`} />
        <Metric label="Impressões" value={fmtNum(c.impressions)} delta={<Delta cur={c.impressions} prev={p.impressions} />} />
        <Metric label="Cliques" value={fmtNum(c.clicks)} delta={<Delta cur={c.clicks} prev={p.clicks} />} />
        <Metric label="CTR" value={fmtPct(c.ctr)} delta={<Delta cur={c.ctr} prev={p.ctr} />} />
        <Metric label="CPC" value={brl(c.cpc)} delta={<Delta cur={c.cpc} prev={p.cpc} invert />} />
        <Metric label="Frequência" value={fmtNum(c.frequency, 2)} hint="Impressões ÷ alcance" />
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Investimento e leads por dia</CardTitle>
            <CardDescription>{period.label}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <MetaDailyChart slug={slug} data={r.series} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Campanhas</CardTitle>
            <CardDescription>Status, gasto e CPL por campanha no período</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {r.campaigns.length === 0 ? (
            <p className="px-5 pb-5 text-xs text-muted-foreground">Nenhuma campanha com dados no período.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="px-5 py-2 font-medium">Campanha</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 text-right font-medium">Gasto</th>
                    <th className="px-3 py-2 text-right font-medium">Leads</th>
                    <th className="px-3 py-2 text-right font-medium">CPL</th>
                    <th className="px-3 py-2 text-right font-medium">CTR</th>
                    {isRino && <th className="px-3 py-2 text-right font-medium">Consultas</th>}
                    <th className="px-5 py-2 text-right font-medium">{isRino ? "Cirurgias" : "Vendas"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {r.campaigns.map((cp) => {
                    const active = (cp.status ?? "").toUpperCase() === "ACTIVE";
                    return (
                      <tr key={cp.id}>
                        <td className="max-w-[320px] px-5 py-2.5">
                          <p className="truncate font-medium" title={cp.name}>
                            {cp.name}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={active ? "ok" : "neutral"}>{active ? "Ativa" : cp.status ? "Pausada" : "—"}</Badge>
                        </td>
                        <td className="num px-3 py-2.5 text-right">{formatBRL(cp.spend)}</td>
                        <td className="num px-3 py-2.5 text-right">{fmtNum(cp.leads)}</td>
                        <td className="num px-3 py-2.5 text-right font-medium">{brl(cp.cpl)}</td>
                        <td className="num px-3 py-2.5 text-right">{fmtPct(cp.ctr)}</td>
                        {isRino && <td className="num px-3 py-2.5 text-right">{fmtNum(cp.appointments)}</td>}
                        <td className="num px-5 py-2.5 text-right">{fmtNum(cp.conversions)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
