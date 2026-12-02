import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarList, Delta, Metric, NoData, fmtNum } from "@/components/reports/bits";
import { ComboChart } from "@/components/reports/combo-chart";
import type { BrandSlug } from "@/lib/brands";
import { getBlingReport } from "@/lib/data/bling";
import { formatBRL, formatDate, monthLabel } from "@/lib/format";
import type { Period } from "@/lib/period";

export async function BlingTab({ slug, clientId, period, hasRef }: { slug: BrandSlug; clientId: string; clientName: string; period: Period; hasRef: boolean }) {
  const r = await getBlingReport(clientId, period);
  const c = r.current;
  const p = r.previous;

  if (!r.lastOrder) {
    return (
      <NoData title="Ainda não chegaram pedidos do Bling para este cliente">
        {hasRef
          ? "A referência da conta Bling já está cadastrada. Assim que o n8n enviar os pedidos para /api/webhooks/bling, os números aparecem aqui."
          : "Cadastre a referência da conta Bling na aba Visão geral (Dados e contrato › Integrações) e configure o fluxo do n8n para /api/webhooks/bling."}
      </NoData>
    );
  }

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Metric label="Pedidos" value={fmtNum(c.orders)} delta={<Delta cur={c.orders} prev={p.orders} />} />
        <Metric label="Faturamento bruto" value={formatBRL(c.gross)} strong delta={<Delta cur={c.gross} prev={p.gross} />} />
        <Metric label="Faturamento líquido" value={formatBRL(c.net)} delta={<Delta cur={c.net} prev={p.net} />} hint="Bruto − taxas dos marketplaces" />
        <Metric label="Ticket médio" value={c.ticket == null ? "—" : formatBRL(c.ticket)} delta={<Delta cur={c.ticket} prev={p.ticket} />} />
        <Metric label="Taxas dos marketplaces" value={formatBRL(c.fees)} hint={c.gross ? `${((c.fees / c.gross) * 100).toFixed(1).replace(".", ",")}% do bruto` : undefined} />
        <Metric label="Último pedido" value={formatDate(r.lastOrder)} />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Faturamento e pedidos por dia</CardTitle>
              <CardDescription>{period.label}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ComboChart slug={slug} data={r.series} x="date" xKind="day" bar={{ key: "gross", name: "Faturamento", money: true }} line={{ key: "orders", name: "Pedidos" }} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Por marketplace</CardTitle>
              <CardDescription>Participação no faturamento bruto</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList items={r.marketplaces.map((m) => ({ label: m.label, count: m.gross, pct: m.share, extra: `${m.orders} pedidos` }))} format={(v) => formatBRL(v)} />
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Faturamento por marketplace</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-5 py-2 font-medium">Canal</th>
                  <th className="px-3 py-2 text-right font-medium">Pedidos</th>
                  <th className="px-3 py-2 text-right font-medium">Bruto</th>
                  <th className="px-3 py-2 text-right font-medium">Taxas</th>
                  <th className="px-3 py-2 text-right font-medium">Líquido</th>
                  <th className="px-5 py-2 text-right font-medium">Ticket médio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {r.marketplaces.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-2.5 font-medium">{m.label}</td>
                    <td className="num px-3 py-2.5 text-right">{m.orders}</td>
                    <td className="num px-3 py-2.5 text-right">{formatBRL(m.gross)}</td>
                    <td className="num px-3 py-2.5 text-right text-muted-foreground">{formatBRL(m.fees)}</td>
                    <td className="num px-3 py-2.5 text-right font-medium">{formatBRL(m.net)}</td>
                    <td className="num px-5 py-2.5 text-right">{formatBRL(m.ticket)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Produtos mais vendidos (curva ABC)</CardTitle>
              <CardDescription>
                A = {r.abcCounts.A} produto(s) com ~80% do faturamento · B = {r.abcCounts.B} · C = {r.abcCounts.C}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {r.abc.length === 0 ? (
              <p className="px-5 pb-5 text-xs text-muted-foreground">Os pedidos do período não trouxeram itens.</p>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-card">
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="px-5 py-2 font-medium">Classe</th>
                      <th className="px-3 py-2 font-medium">Produto</th>
                      <th className="px-3 py-2 text-right font-medium">Qtd.</th>
                      <th className="px-3 py-2 text-right font-medium">Faturamento</th>
                      <th className="px-5 py-2 text-right font-medium">% acumulado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {r.abc.slice(0, 60).map((pr) => (
                      <tr key={`${pr.sku}-${pr.name}`}>
                        <td className="px-5 py-2">
                          <Badge tone={pr.cls === "A" ? "ok" : pr.cls === "B" ? "warn" : "neutral"}>{pr.cls}</Badge>
                        </td>
                        <td className="max-w-[300px] px-3 py-2">
                          <p className="truncate font-medium" title={pr.name}>
                            {pr.name}
                          </p>
                          {pr.sku && <p className="text-[11px] text-muted-foreground">SKU {pr.sku}</p>}
                        </td>
                        <td className="num px-3 py-2 text-right">{fmtNum(pr.qty)}</td>
                        <td className="num px-3 py-2 text-right">{formatBRL(pr.revenue)}</td>
                        <td className="num px-5 py-2 text-right text-muted-foreground">{(pr.cum * 100).toFixed(1).replace(".", ",")}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Comparativo mensal</CardTitle>
                <CardDescription>Faturamento bruto dos últimos 6 meses</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <ComboChart slug={slug} data={r.months} x="month" xKind="month" bar={{ key: "gross", name: "Faturamento", money: true }} line={{ key: "orders", name: "Pedidos" }} height={220} />
              <ul className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                {r.months.slice(-3).map((m) => (
                  <li key={m.month} className="rounded-md bg-muted px-2 py-1.5">
                    <span className="block font-medium text-foreground">{monthLabel(m.month)}</span>
                    {formatBRL(m.gross)} · {m.orders} ped.
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Status dos pedidos</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <BarList
                items={(() => {
                  const tot = r.status.reduce((a, s) => a + s.count, 0);
                  return r.status.map((s) => ({ label: s.label, count: s.count, pct: tot ? s.count / tot : 0 }));
                })()}
              />
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
