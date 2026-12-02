import Link from "next/link";
import { HealthList, HealthSummary } from "@/components/health";
import { Kpi, PageHeader } from "@/components/kpi";
import { CaktoSection } from "@/components/client-tabs/cakto-section";
import { parsePeriod } from "@/lib/period";
import { RevenueChart } from "@/components/revenue-chart";
import { UrgentTaskList } from "@/components/task-list";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getFinanceSummary, getMonthlyRevenue, getReceivables } from "@/lib/data/finance";
import { getClientsHealth, healthCounts } from "@/lib/data/health";
import { getUrgentTasks } from "@/lib/data/tasks";
import { currentMonth, formatBRL, formatDate, formatNumber, monthLongLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CompanyDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ empresa: string }>;
  searchParams: Promise<{ periodo?: string; de?: string; ate?: string }>;
}) {
  const { empresa } = await params;
  const sp = await searchParams;
  const { company, brand } = await getCompanyOr404(empresa);
  const [s, revenue, health, receivables, tasks] = await Promise.all([
    getFinanceSummary(company.id),
    getMonthlyRevenue(12, company.id),
    getClientsHealth(company.id),
    getReceivables(company.id),
    getUrgentTasks(company.id, 8),
  ]);
  const mes = monthLongLabel(currentMonth());
  const showNewClients = brand.slug !== "fecha-mais-solar"; // FMS atende 3 clientes fixos: sem métrica de aquisição

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${company.segment} · ${mes}`}
        actions={
          <>
            <Link href={`/${empresa}/clientes`} className={buttonClass("outline", "sm")}>
              Clientes
            </Link>
            <Link href={`/${empresa}/financeiro`} className={buttonClass("primary", "sm")}>
              Financeiro
            </Link>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Faturado desde a abertura" value={formatBRL(s.faturadoTotal)} tone="brand" />
        <Kpi label="Faturado no mês" value={formatBRL(s.faturadoMes)} />
        <Kpi label="Previsão a receber no mês" value={formatBRL(s.aReceberMes)} />
        <Kpi label="MRR (recorrência)" value={formatBRL(s.mrr)} />
        <Kpi label="Em atraso" value={formatBRL(s.emAtraso)} tone={s.emAtraso > 0 ? "bad" : "default"} />
        <Kpi label="Clientes ativos" value={formatNumber(s.ativos)} />
        <Kpi label="Serviços finalizados" value={formatNumber(s.finalizados)} />
        {showNewClients && <Kpi label="Clientes novos no mês" value={formatNumber(s.novosMes)} />}
        <Kpi label="Ticket médio" value={formatBRL(s.ticketMedio)} hint={brand.slug === "tangent" ? "Contratos B2B (cursos: veja abaixo)" : "MRR ÷ clientes ativos"} />
        <Kpi label="LTV médio por cliente" value={formatBRL(s.ltvMedio)} hint="Total pago ÷ clientes pagantes" />
      </section>

      {brand.slug === "tangent" && (
        <div className="mt-8">
          <CaktoSection companyId={company.id} period={parsePeriod(sp)} />
        </div>
      )}

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Faturamento mensal</CardTitle>
              <CardDescription>Pagamentos recebidos nos últimos 12 meses</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <RevenueChart data={revenue} slugs={[brand.slug]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Semáforo de saúde</CardTitle>
              <CardDescription>Clientes ativos desta empresa</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-3 rounded-md bg-muted px-3 py-2">
              <HealthSummary counts={healthCounts(health)} />
            </div>
            <HealthList items={health} />
          </CardContent>
        </Card>
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>A receber neste mês</CardTitle>
              <CardDescription>Lançamentos pendentes e mensalidades ainda não lançadas</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {receivables.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">Nada pendente para este mês.</p>
            ) : (
              <ul className="divide-y divide-border">
                {receivables.map((r, i) => (
                  <li key={r.paymentId ?? `${r.clientId}-${i}`} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      {r.clientId ? (
                        <Link href={`/${empresa}/clientes/${r.clientId}`} className="truncate text-sm font-medium hover:underline">
                          {r.clientName}
                        </Link>
                      ) : (
                        <p className="truncate text-sm font-medium">{r.clientName}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {r.kind === "mensalidade" ? "Mensalidade" : r.kind === "avulso" ? "Serviço avulso" : r.kind}
                        {!r.paymentId && " · ainda não lançada"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="num text-sm font-semibold">{formatBRL(r.amount)}</p>
                      {r.late ? (
                        <Badge tone="bad">Venceu {formatDate(r.dueDate)}</Badge>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">{r.dueDate ? `Vence ${formatDate(r.dueDate)}` : "Sem vencimento"}</p>
                      )}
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
              <CardTitle>Demandas urgentes e atrasadas</CardTitle>
              <CardDescription>Clique para abrir a tarefa no gestor de projetos</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <UrgentTaskList tasks={tasks} />
          </CardContent>
        </Card>
      </section>
    </>
  );
}
