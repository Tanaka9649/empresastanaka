import Link from "next/link";
import { sql } from "drizzle-orm";
import { Check, ChevronLeft, ChevronRight, ReceiptText } from "lucide-react";
import { generateMonthlyCharges, markPaymentPaid } from "@/app/actions/payments";
import { SubmitButton } from "@/components/action-forms";
import { Kpi, PageHeader } from "@/components/kpi";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getDb } from "@/lib/db";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getFinanceSummary } from "@/lib/data/finance";
import { addMonths, currentMonth, formatBRL, formatDate, monthBounds, monthLongLabel, todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { mensalidade: "Mensalidade", avulso: "Avulso", setup: "Setup", outro: "Outro" };

export default async function FinancePage({
  params,
  searchParams,
}: {
  params: Promise<{ empresa: string }>;
  searchParams: Promise<{ mes?: string }>;
}) {
  const { empresa } = await params;
  const { mes } = await searchParams;
  const { company } = await getCompanyOr404(empresa);
  const month = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : currentMonth();
  const { start, end } = monthBounds(month);
  const today = todayISO();

  const [summary, res] = await Promise.all([
    getFinanceSummary(company.id),
    getDb().execute(sql`
      SELECT p.id, p.kind, p.description, p.amount::float8 AS amount, p.due_date::text AS due_date, p.paid_at::text AS paid_at, p.status, p.reference_month,
             c.id AS client_id, c.name AS client_name
      FROM contracts_payments p LEFT JOIN clients c ON c.id = p.client_id
      WHERE p.company_id = ${company.id}
        AND (p.paid_at BETWEEN ${start} AND ${end}
             OR p.due_date BETWEEN ${start} AND ${end}
             OR (p.due_date IS NULL AND p.paid_at IS NULL AND p.reference_month = ${month}))
      ORDER BY COALESCE(p.due_date, p.paid_at) ASC NULLS LAST, c.name
    `),
  ]);
  const rows = res.rows as {
    id: string; kind: string; description: string | null; amount: number; due_date: string | null; paid_at: string | null;
    status: string; reference_month: string | null; client_id: string | null; client_name: string | null;
  }[];
  const recebido = rows.filter((r) => r.status === "pago" && r.paid_at && r.paid_at >= start && r.paid_at <= end).reduce((a, r) => a + Number(r.amount), 0);
  const pendente = rows.filter((r) => r.status === "pendente").reduce((a, r) => a + Number(r.amount), 0);
  const isCurrent = month === currentMonth();

  return (
    <>
      <PageHeader
        title="Financeiro e recorrência"
        description="Mensalidades, serviços avulsos e previsão de recebimento"
        actions={
          isCurrent ? (
            <form action={generateMonthlyCharges.bind(null, empresa)}>
              <SubmitButton size="sm">
                <ReceiptText className="h-4 w-4" /> Lançar mensalidades do mês
              </SubmitButton>
            </form>
          ) : undefined
        }
      />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Faturado desde a abertura" value={formatBRL(summary.faturadoTotal)} tone="brand" />
        <Kpi label="MRR atual" value={formatBRL(summary.mrr)} />
        <Kpi label="Ticket médio" value={formatBRL(summary.ticketMedio)} />
        <Kpi label="LTV médio" value={formatBRL(summary.ltvMedio)} />
      </section>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Link href={`?mes=${addMonths(month, -1)}`} className={buttonClass("outline", "icon")} aria-label="Mês anterior">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="min-w-[160px] text-center text-sm font-semibold capitalize">{monthLongLabel(month)}</span>
          <Link href={`?mes=${addMonths(month, 1)}`} className={buttonClass("outline", "icon")} aria-label="Próximo mês">
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="flex gap-6 text-sm">
          <span>
            <span className="text-muted-foreground">Recebido: </span>
            <span className="num font-semibold text-ok">{formatBRL(recebido)}</span>
          </span>
          <span>
            <span className="text-muted-foreground">Pendente: </span>
            <span className="num font-semibold">{formatBRL(pendente)}</span>
          </span>
        </div>
      </div>

      <Card className="mt-3">
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs text-muted-foreground">
              Nenhum lançamento neste mês.{isCurrent && " Use “Lançar mensalidades do mês” para gerar as cobranças dos contratos ativos."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="px-5 py-3 font-medium">Cliente</th>
                    <th className="px-3 py-3 font-medium">Tipo</th>
                    <th className="px-3 py-3 font-medium">Vencimento</th>
                    <th className="px-3 py-3 text-right font-medium">Valor</th>
                    <th className="px-3 py-3 font-medium">Situação</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const late = r.status === "pendente" && !!r.due_date && r.due_date < today;
                    return (
                      <tr key={r.id}>
                        <td className="px-5 py-2.5">
                          {r.client_id ? (
                            <Link href={`/${empresa}/clientes/${r.client_id}`} className="font-medium hover:underline">
                              {r.client_name}
                            </Link>
                          ) : (
                            <span className="font-medium">{r.description ?? "—"}</span>
                          )}
                          {r.description && r.client_id && <p className="text-xs text-muted-foreground">{r.description}</p>}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">{KIND[r.kind] ?? r.kind}</td>
                        <td className="px-3 py-2.5 text-muted-foreground">{formatDate(r.due_date)}</td>
                        <td className="num px-3 py-2.5 text-right font-medium">{formatBRL(Number(r.amount))}</td>
                        <td className="px-3 py-2.5">
                          {r.status === "pago" ? (
                            <Badge tone="ok">Pago {formatDate(r.paid_at)}</Badge>
                          ) : r.status === "cancelado" ? (
                            <Badge>Cancelado</Badge>
                          ) : late ? (
                            <Badge tone="bad">Atrasado</Badge>
                          ) : (
                            <Badge tone="warn">Pendente</Badge>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {r.status === "pendente" && (
                            <form action={markPaymentPaid.bind(null, empresa, r.id)}>
                              <SubmitButton variant="outline" size="sm">
                                <Check className="h-3.5 w-3.5" /> Recebido
                              </SubmitButton>
                            </form>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
