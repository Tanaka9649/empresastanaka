import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { HealthList, HealthSummary } from "@/components/health";
import { Kpi, PageHeader } from "@/components/kpi";
import { RevenueChart } from "@/components/revenue-chart";
import { UrgentTaskList } from "@/components/task-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BRAND_LIST, BRANDS, isBrandSlug } from "@/lib/brands";
import { getCompaniesWithSummary, getFinanceSummary, getMonthlyRevenue } from "@/lib/data/finance";
import { getClientsHealth, healthCounts } from "@/lib/data/health";
import { getUrgentTasks } from "@/lib/data/tasks";
import { currentMonth, formatBRL, formatNumber, monthLongLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function HubPage() {
  const [total, perCompany, revenue, health, tasks] = await Promise.all([
    getFinanceSummary(),
    getCompaniesWithSummary(),
    getMonthlyRevenue(12),
    getClientsHealth(),
    getUrgentTasks(undefined, 10),
  ]);
  const counts = healthCounts(health);
  const mes = monthLongLabel(currentMonth());

  return (
    <>
      <PageHeader
        title="Tanaka Metrics Control"
        description={`Visão consolidada das 4 empresas · ${mes}`}
      />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Faturado desde a abertura" value={formatBRL(total.faturadoTotal)} className="col-span-2 md:col-span-1" />
        <Kpi label={`Faturado em ${mes.split(" ")[0].toLowerCase()}`} value={formatBRL(total.faturadoMes)} />
        <Kpi label="A receber no mês" value={formatBRL(total.aReceberMes)} hint={total.emAtraso ? `${formatBRL(total.emAtraso)} em atraso` : undefined} />
        <Kpi label="MRR (recorrência)" value={formatBRL(total.mrr)} />
        <Kpi label="Clientes ativos" value={formatNumber(total.ativos)} />
        <Kpi label="Serviços finalizados" value={formatNumber(total.finalizados)} />
      </section>

      <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {perCompany.map(({ company, summary }) => {
          if (!isBrandSlug(company.slug)) return null;
          const companyHealth = healthCounts(health.filter((h) => h.companyId === company.id));
          return (
            <Link
              key={company.id}
              href={`/${company.slug}`}
              data-brand={company.slug}
              className="group relative overflow-hidden rounded-lg border border-border bg-card p-5 shadow-sm transition hover:border-brand"
            >
              <span className="absolute inset-x-0 top-0 h-1 bg-brand" aria-hidden />
              <div className="flex h-12 items-center justify-between">
                <BrandLogo slug={company.slug} height={BRANDS[company.slug].logoAspect > 3 ? 22 : 42} />
                <ArrowUpRight className="h-4 w-4 text-muted-foreground transition group-hover:text-brand" />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">Faturado total</dt>
                  <dd className="num mt-0.5 text-sm font-semibold">{formatBRL(summary.faturadoTotal)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">No mês</dt>
                  <dd className="num mt-0.5 text-sm font-semibold">{formatBRL(summary.faturadoMes)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">MRR</dt>
                  <dd className="num mt-0.5 text-sm font-semibold text-brand">{formatBRL(summary.mrr)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Clientes ativos</dt>
                  <dd className="num mt-0.5 text-sm font-semibold">{summary.ativos}</dd>
                </div>
              </dl>
              <div className="mt-4 border-t border-border pt-3">
                <HealthSummary counts={companyHealth} />
              </div>
            </Link>
          );
        })}
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Faturamento mensal</CardTitle>
              <CardDescription>Pagamentos recebidos nos últimos 12 meses, por empresa</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <RevenueChart data={revenue} slugs={BRAND_LIST.map((b) => b.slug)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Semáforo de saúde</CardTitle>
              <CardDescription>Todos os clientes ativos</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-3 rounded-md bg-muted px-3 py-2">
              <HealthSummary counts={counts} />
            </div>
            <HealthList items={health} showCompany limit={8} />
          </CardContent>
        </Card>
      </section>

      <section className="mt-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Demandas urgentes e atrasadas</CardTitle>
              <CardDescription>Tarefas vencidas, vencendo hoje ou marcadas como urgentes</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <UrgentTaskList tasks={tasks} showCompany />
          </CardContent>
        </Card>
      </section>
    </>
  );
}
