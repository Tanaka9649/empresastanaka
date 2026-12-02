import "server-only";
import { getAllCompanies } from "@/lib/data/companies";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { addMonths, currentMonth, monthBounds, todayISO } from "@/lib/format";
import { getCaktoSubscriptions } from "@/lib/data/cakto";

/**
 * Regras financeiras (documentadas também em docs/SCHEMA.md):
 * - Faturado desde a abertura = soma de contracts_payments.amount com status 'pago'
 * - Faturado no mês = idem, com paid_at dentro do mês atual
 * - MRR = soma de clients.monthly_fee dos contratos com contract_status 'ativo'
 * - Previsão a receber no mês = lançamentos 'pendente' com vencimento no mês
 *   + mensalidades de contratos ativos que ainda não têm lançamento no mês
 * - Ticket médio = MRR / clientes ativos com mensalidade
 * - LTV médio = faturado total / clientes que já pagaram algo
 * - Serviços finalizados = contratos 'finalizado' + serviços avulsos pagos
 */
export type FinanceSummary = {
  faturadoTotal: number;
  faturadoMes: number;
  aReceberMes: number;
  emAtraso: number;
  mrr: number;
  ativos: number;
  finalizados: number;
  novosMes: number;
  ticketMedio: number;
  ltvMedio: number;
};

type Row = Record<string, unknown>;
const n = (v: unknown) => (v == null ? 0 : Number(v));

export async function getFinanceSummary(companyId?: number): Promise<FinanceSummary> {
  const db = getDb();
  const month = currentMonth();
  const { start, end } = monthBounds(month);
  const today = todayISO();
  const cf = companyId ? sql`AND company_id = ${companyId}` : sql``;
  const ccf = companyId ? sql`AND c.company_id = ${companyId}` : sql``;

  // Totais e assinaturas da Cakto em paralelo (uma ida ao banco em vez de duas em sequência)
  const [res, subs] = await Promise.all([db.execute(sql`
    SELECT
      (SELECT COALESCE(SUM(amount),0)::float8 FROM contracts_payments WHERE status='pago' ${cf}) AS faturado_total,
      (SELECT COALESCE(SUM(amount),0)::float8 FROM contracts_payments WHERE status='pago' AND paid_at BETWEEN ${start} AND ${end} ${cf}) AS faturado_mes,
      (SELECT COALESCE(SUM(amount),0)::float8 FROM contracts_payments
         WHERE status='pendente' ${cf}
           AND (due_date BETWEEN ${start} AND ${end} OR (due_date IS NULL AND reference_month = ${month}))) AS pendente_mes,
      (SELECT COALESCE(SUM(c.monthly_fee),0)::float8 FROM clients c
         WHERE c.contract_status='ativo' AND c.monthly_fee > 0 ${ccf}
           AND NOT EXISTS (SELECT 1 FROM contracts_payments p WHERE p.client_id=c.id AND p.kind='mensalidade'
                             AND p.reference_month=${month} AND p.status <> 'cancelado')) AS mensalidades_sem_lancamento,
      (SELECT COALESCE(SUM(amount),0)::float8 FROM contracts_payments WHERE status='pendente' AND due_date < ${today} ${cf}) AS em_atraso,
      (SELECT COALESCE(SUM(monthly_fee),0)::float8 FROM clients WHERE contract_status='ativo' ${cf}) AS mrr,
      (SELECT COUNT(*)::int FROM clients WHERE contract_status='ativo' ${cf}) AS ativos,
      (SELECT COUNT(*)::int FROM clients WHERE contract_status='ativo' AND monthly_fee > 0 ${cf}) AS ativos_pagantes,
      (SELECT COUNT(*)::int FROM clients WHERE contract_status='finalizado' ${cf})
        + (SELECT COUNT(*)::int FROM contracts_payments WHERE kind='avulso' AND status='pago' ${cf}) AS finalizados,
      (SELECT COUNT(*)::int FROM clients WHERE contract_start BETWEEN ${start} AND ${end} ${cf}) AS novos_mes,
      (SELECT COUNT(DISTINCT client_id)::int FROM contracts_payments WHERE status='pago' AND client_id IS NOT NULL ${cf}) AS clientes_pagantes,
      (SELECT COALESCE(SUM(amount),0)::float8 FROM cakto_sales WHERE status='aprovada' ${cf}) AS cakto_total,
      (SELECT COALESCE(SUM(amount),0)::float8 FROM cakto_sales WHERE status='aprovada'
         AND (sold_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN ${start} AND ${end} ${cf}) AS cakto_mes
  `), companyId ? getCaktoSubscriptions(companyId) : getCaktoSubscriptionsAll()]);
  const r = (res.rows[0] ?? {}) as Row;
  const mrr = n(r.mrr);
  const pagantes = n(r.clientes_pagantes);
  const ativosPagantes = n(r.ativos_pagantes);
  // Vendas da Cakto (Tangent) entram no faturado; assinaturas ativas entram no MRR
  return {
    faturadoTotal: n(r.faturado_total) + n(r.cakto_total),
    faturadoMes: n(r.faturado_mes) + n(r.cakto_mes),
    aReceberMes: n(r.pendente_mes) + n(r.mensalidades_sem_lancamento),
    emAtraso: n(r.em_atraso),
    mrr: mrr + subs.mrr,
    ativos: n(r.ativos),
    finalizados: n(r.finalizados),
    novosMes: n(r.novos_mes),
    ticketMedio: ativosPagantes ? mrr / ativosPagantes : 0,
    ltvMedio: pagantes ? n(r.faturado_total) / pagantes : 0,
  };
}

async function getCaktoSubscriptionsAll() {
  const companies = await getAllCompanies();
  const all = await Promise.all(companies.map((c) => getCaktoSubscriptions(c.id)));
  return all.reduce((a, b) => ({ subs: a.subs + b.subs, mrr: a.mrr + b.mrr }), { subs: 0, mrr: 0 });
}

/** Faturamento pago por mês (últimos N meses), separado por empresa */
export async function getMonthlyRevenue(months = 12, companyId?: number) {
  const db = getDb();
  const last = currentMonth();
  const first = addMonths(last, -(months - 1));
  const cf = companyId ? sql`AND p.company_id = ${companyId}` : sql``;
  const res = await db.execute(sql`
    SELECT month, slug, SUM(total)::float8 AS total FROM (
      SELECT to_char(p.paid_at, 'YYYY-MM') AS month, c.slug, p.amount AS total
      FROM contracts_payments p JOIN companies c ON c.id = p.company_id
      WHERE p.status='pago' AND p.paid_at >= ${first + "-01"} ${cf}
      UNION ALL
      SELECT to_char((p.sold_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM'), c.slug, p.amount
      FROM cakto_sales p JOIN companies c ON c.id = p.company_id
      WHERE p.status='aprovada' AND p.sold_at >= ${first + "-01"}::date ${cf}
    ) x
    GROUP BY 1, 2
  `);
  const out: { month: string; [slug: string]: number | string }[] = [];
  for (let i = 0; i < months; i++) out.push({ month: addMonths(first, i) });
  for (const row of res.rows as Row[]) {
    const item = out.find((o) => o.month === row.month);
    if (item) item[String(row.slug)] = n(row.total);
  }
  return out;
}

/** Resumo financeiro de todas as empresas em uma chamada (para o hub) */
export async function getCompaniesWithSummary() {
  const companies = await getAllCompanies();
  const summaries = await Promise.all(companies.map((c) => getFinanceSummary(c.id)));
  return companies.map((c, i) => ({ company: c, summary: summaries[i] }));
}

export type Receivable = {
  clientId: string | null;
  clientName: string;
  amount: number;
  dueDate: string | null;
  kind: string;
  paymentId: string | null; // null = mensalidade ainda não lançada
  late: boolean;
};

/** O que falta receber no mês: lançamentos pendentes + mensalidades ainda não lançadas */
export async function getReceivables(companyId: number): Promise<Receivable[]> {
  const db = getDb();
  const month = currentMonth();
  const { start, end } = monthBounds(month);
  const today = todayISO();
  const res = await db.execute(sql`
    SELECT p.id AS payment_id, p.client_id, COALESCE(c.name, p.description, 'Lançamento') AS client_name,
           p.amount::float8 AS amount, p.due_date::text AS due_date, p.kind
    FROM contracts_payments p LEFT JOIN clients c ON c.id = p.client_id
    WHERE p.company_id = ${companyId} AND p.status = 'pendente'
      AND (p.due_date <= ${end} OR (p.due_date IS NULL AND p.reference_month = ${month}))
    UNION ALL
    SELECT NULL, c.id, c.name, c.monthly_fee::float8,
           CASE WHEN c.due_day IS NULL THEN NULL
                ELSE make_date(${Number(month.slice(0, 4))}, ${Number(month.slice(5, 7))},
                               LEAST(c.due_day, EXTRACT(DAY FROM (${start}::date + INTERVAL '1 month - 1 day'))::int))::text END,
           'mensalidade'
    FROM clients c
    WHERE c.company_id = ${companyId} AND c.contract_status = 'ativo' AND c.monthly_fee > 0
      AND NOT EXISTS (SELECT 1 FROM contracts_payments p WHERE p.client_id = c.id AND p.kind = 'mensalidade'
                        AND p.reference_month = ${month} AND p.status <> 'cancelado')
    ORDER BY 5 ASC NULLS LAST
  `);
  return (res.rows as Record<string, unknown>[]).map((r) => {
    const due = r.due_date ? String(r.due_date).slice(0, 10) : null;
    return {
      clientId: (r.client_id as string) ?? null,
      clientName: String(r.client_name),
      amount: n(r.amount),
      dueDate: due,
      kind: String(r.kind),
      paymentId: (r.payment_id as string) ?? null,
      late: !!due && due < today,
    };
  });
}
