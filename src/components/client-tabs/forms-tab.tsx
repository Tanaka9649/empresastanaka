import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarList, Metric, NoData, fmtNum } from "@/components/reports/bits";
import { LeadTable } from "@/components/reports/lead-table";
import type { BrandSlug } from "@/lib/brands";
import { getFormReport } from "@/lib/data/forms";
import { formatBRL } from "@/lib/format";
import type { Period } from "@/lib/period";

export async function FormsTab({ slug, clientId, clientName, period }: { slug: BrandSlug; clientId: string; clientName: string; period: Period }) {
  const r = await getFormReport(clientId, period);
  const solar = slug === "fecha-mais-solar";

  if (r.total === 0) {
    return (
      <NoData title="Nenhum lead de formulário no período">
        Os leads do Meta Lead Ads chegam pelo n8n em /api/webhooks/meta-lead-form com todos os campos preenchidos. Tente um período maior ou confira o fluxo.
      </NoData>
    );
  }

  const top = r.cities.slice(0, 15);
  const firstPct = (() => {
    const f = r.rino.firstSurgery.find((d) => d.label === "Primeira cirurgia");
    return f ? f.pct : null;
  })();

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Metric label="Leads de formulário" value={fmtNum(r.total)} strong />
        <Metric label="CPL médio" value={r.avgCpl == null ? "—" : formatBRL(r.avgCpl)} hint="Gasto do período ÷ leads do Meta" />
        {solar ? (
          <>
            <Metric
              label="Consumo médio"
              value={r.solar.avgKwh == null ? "—" : `${fmtNum(r.solar.avgKwh)} kWh`}
              hint={`${r.solar.withKwh} lead(s) informaram`}
            />
            <Metric label="Conta de luz média" value={r.solar.avgBill == null ? "—" : formatBRL(r.solar.avgBill)} hint={`${r.solar.withBill} lead(s) informaram`} />
          </>
        ) : (
          <>
            <Metric label="Cidades diferentes" value={fmtNum(r.cities.filter((c) => c.city !== "Não informada").length)} />
            <Metric label="Primeira cirurgia" value={firstPct == null ? "—" : `${Math.round(firstPct * 100)}%`} hint="Entre quem respondeu" />
          </>
        )}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Principais cidades</CardTitle>
              <CardDescription>Leads, participação e CPL estimado pela campanha de origem de cada lead</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="px-5 py-2 font-medium">#</th>
                    <th className="px-3 py-2 font-medium">Cidade</th>
                    <th className="px-3 py-2 text-right font-medium">Leads</th>
                    <th className="px-3 py-2 text-right font-medium">% do total</th>
                    <th className="px-5 py-2 text-right font-medium">CPL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {top.map((c, i) => (
                    <tr key={c.city}>
                      <td className="num px-5 py-2 text-xs text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-2 font-medium">
                        <div>{c.city}</div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-brand" style={{ width: `${(c.count / top[0].count) * 100}%` }} />
                        </div>
                      </td>
                      <td className="num px-3 py-2 text-right">{c.count}</td>
                      <td className="num px-3 py-2 text-right">{(c.pct * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</td>
                      <td className="num px-5 py-2 text-right">{c.cpl == null ? "—" : formatBRL(c.cpl)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {r.cities.length > 15 && <p className="px-5 py-3 text-xs text-muted-foreground">+ {r.cities.length - 15} outras cidades na tabela de leads abaixo</p>}
          </CardContent>
        </Card>

        <div className="space-y-4">
          {solar ? (
            <>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Faixa de consumo (geração necessária)</CardTitle>
                    <CardDescription>kWh/mês informado no formulário</CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  <BarList items={r.solar.kwhDist} empty="Nenhum lead informou consumo." />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Faixa da conta de luz</CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <BarList items={r.solar.billDist} empty="Nenhum lead informou a conta de luz." />
                </CardContent>
              </Card>
            </>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Queixa / procedimento</CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <BarList items={r.rino.procedures} empty="Campo não preenchido nos leads." />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Primeira rinoplastia ou secundária</CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <BarList items={r.rino.firstSurgery} empty="Campo não preenchido nos leads." />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Previsão de cirurgia</CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <BarList items={r.rino.forecast} empty="Campo não preenchido nos leads." />
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </section>

      {r.dynamic.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-semibold">Outras respostas do formulário</h3>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {r.dynamic.map((f) => (
              <Card key={f.key}>
                <CardHeader>
                  <div>
                    <CardTitle className="first-letter:uppercase">{f.label}</CardTitle>
                    <CardDescription>{f.total} resposta(s)</CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  <BarList items={f.dist} />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Todos os leads do formulário</CardTitle>
            <CardDescription>{period.label}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <LeadTable rows={r.leads} kind={solar ? "solar" : "rino"} fileName={`leads-${clientName.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}-${period.from}-a-${period.to}`} />
        </CardContent>
      </Card>
    </div>
  );
}
