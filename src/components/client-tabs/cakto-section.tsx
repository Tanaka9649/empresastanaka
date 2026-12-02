import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ComboChart } from "@/components/reports/combo-chart";
import { BarList, Delta, Metric, NoData, fmtNum, fmtPct } from "@/components/reports/bits";
import { PeriodFilter } from "@/components/reports/period-filter";
import { getCaktoReport } from "@/lib/data/cakto";
import { formatBRL, formatDate } from "@/lib/format";
import type { Period } from "@/lib/period";

const STATUS: Record<string, { label: string; tone: "ok" | "bad" | "warn" | "neutral" }> = {
  aprovada: { label: "Aprovada", tone: "ok" },
  reembolsada: { label: "Reembolsada", tone: "bad" },
  chargeback: { label: "Chargeback", tone: "bad" },
  pendente: { label: "Pendente", tone: "warn" },
  cancelada: { label: "Cancelada", tone: "neutral" },
};

/** Vendas de cursos e assinaturas da Tangent (Cakto) — usado no dashboard da Tangent */
export async function CaktoSection({ companyId, period }: { companyId: number; period: Period }) {
  const r = await getCaktoReport(companyId, period);
  const c = r.period;
  if (r.total.sales === 0 && c.refunds === 0 && r.recent.length === 0) {
    return (
      <NoData title="Nenhuma venda da Cakto registrada ainda">
        Configure o webhook da Cakto (direto ou pelo n8n) para enviar compras, assinaturas e reembolsos para /api/webhooks/cakto. As vendas entram no faturamento e
        no MRR da Tangent automaticamente.
      </NoData>
    );
  }
  const totalProducts = r.products.reduce((a, p) => a + p.gross, 0);
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Cursos e assinaturas (Cakto)</h2>
          <p className="text-xs text-muted-foreground">
            Desde a abertura: {fmtNum(r.total.sales)} vendas · {formatBRL(r.total.gross)} · neste mês: {fmtNum(r.total.salesMonth)} vendas · {formatBRL(r.total.grossMonth)}
          </p>
        </div>
        <PeriodFilter preset={period.preset} from={period.from} to={period.to} label={`${formatDate(period.from)} a ${formatDate(period.to)}`} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Metric label="Cursos vendidos" value={fmtNum(c.sales)} strong delta={<Delta cur={c.sales} prev={r.previous.sales} />} />
        <Metric label="Faturamento" value={formatBRL(c.gross)} delta={<Delta cur={c.gross} prev={r.previous.gross} />} />
        <Metric label="Ticket médio" value={c.ticket == null ? "—" : formatBRL(c.ticket)} delta={<Delta cur={c.ticket} prev={r.previous.ticket} />} />
        <Metric label="Reembolsos" value={`${fmtNum(c.refunds)} · ${formatBRL(c.refunded)}`} hint={c.refundRate == null ? undefined : `Taxa de ${fmtPct(c.refundRate, 1)}`} />
        <Metric label="Assinaturas ativas" value={fmtNum(r.subs.subs)} hint="Pagas nos últimos 35 dias" />
        <Metric label="MRR das assinaturas" value={formatBRL(r.subs.mrr)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Vendas por mês</CardTitle>
              <CardDescription>Faturamento aprovado nos últimos 12 meses</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ComboChart slug="tangent" data={r.months} x="month" xKind="month" bar={{ key: "gross", name: "Faturamento", money: true }} line={{ key: "sales", name: "Vendas" }} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Ranking de cursos e produtos</CardTitle>
              <CardDescription>{period.label}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList
              items={r.products.map((p) => ({ label: p.name, count: p.gross, pct: totalProducts ? p.gross / totalProducts : 0, extra: `${p.sales} venda(s)${p.refunds ? ` · ${p.refunds} reemb.` : ""}` }))}
              format={(v) => formatBRL(v)}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Últimas vendas</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-5 py-2 font-medium">Data</th>
                  <th className="px-3 py-2 font-medium">Produto</th>
                  <th className="px-3 py-2 font-medium">Cliente</th>
                  <th className="px-3 py-2 font-medium">Tipo</th>
                  <th className="px-3 py-2 text-right font-medium">Valor</th>
                  <th className="px-5 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {r.recent.map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-2 text-xs text-muted-foreground">{formatDate(new Date(s.soldAt))}</td>
                    <td className="px-3 py-2 font-medium">{s.product}</td>
                    <td className="px-3 py-2">{s.customer}</td>
                    <td className="px-3 py-2 text-xs">{s.type === "assinatura" ? "Assinatura" : s.type === "renovacao" ? "Renovação" : "Venda"}</td>
                    <td className="num px-3 py-2 text-right">{formatBRL(s.amount)}</td>
                    <td className="px-5 py-2">
                      <Badge tone={STATUS[s.status]?.tone ?? "neutral"}>{STATUS[s.status]?.label ?? s.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
