import Link from "next/link";
import { ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { HealthList, HealthSummary } from "@/components/health";
import { Kpi, PageHeader } from "@/components/kpi";
import { RevenueChart } from "@/components/revenue-chart";
import { UrgentTaskList } from "@/components/task-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BRAND_LIST, isBrandSlug, logoHeight } from "@/lib/brands";
import { getCompaniesWithSummary, getMonthlyRevenue } from "@/lib/data/finance";
import { setCompanyHidden } from "@/app/actions/companies";
import { SubmitButton } from "@/components/action-forms";
import { getClientsHealth, healthCounts } from "@/lib/data/health";
import { getUrgentTasks } from "@/lib/data/tasks";
import { currentMonth, formatBRL, formatNumber, monthLongLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function HubPage() {
  const [perCompanyAll, revenue, healthAll, tasksAll] = await Promise.all([
    getCompaniesWithSummary(),
    getMonthlyRevenue(12),
    getClientsHealth(),
    getUrgentTasks(undefined, 40),
  ]);
  // Empresas ocultas saem de todos os números do Hub
  const perCompany = perCompanyAll.filter((c) => !c.company.isHidden);
  const hiddenCompanies = perCompanyAll.filter((c) => c.company.isHidden).map((c) => c.company);
  const visibleIds = new Set(perCompany.map((c) => c.company.id));
  const visibleSlugs = BRAND_LIST.map((b) => b.slug).filter((s) => perCompany.some((c) => c.company.slug === s));
  const health = healthAll.filter((h) => visibleIds.has(h.companyId));
  const tasks = tasksAll.filter((t) => visibleSlugs.includes(t.companySlug as never)).slice(0, 10);
  const total = perCompany.reduce(
    (acc, { summary: s }) => ({
      faturadoTotal: acc.faturadoTotal + s.faturadoTotal,
      faturadoMes: acc.faturadoMes + s.faturadoMes,
      aReceberMes: acc.aReceberMes + s.aReceberMes,
      emAtraso: acc.emAtraso + s.emAtraso,
      mrr: acc.mrr + s.mrr,
      ativos: acc.ativos + s.ativos,
      finalizados: acc.finalizados + s.finalizados,
    }),
    { faturadoTotal: 0, faturadoMes: 0, aReceberMes: 0, emAtraso: 0, mrr: 0, ativos: 0, finalizados: 0 },
  );
  const counts = healthCounts(health);
  const mes = monthLongLabel(currentMonth());

  return (
    <>
      <PageHeader
        title="Tanaka Metrics Control"
        description={`Visão consolidada de ${perCompany.length === 4 ? "todas as 4 empresas" : perCompany.length === 1 ? "1 empresa" : `${perCompany.length} empresas`} · ${mes}`}
      />
      {hiddenCompanies.length > 0 && (
        <div className="-mt-3 mb-5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <EyeOff className="h-3.5 w-3.5" /> Ocultas dos resultados:
          {hiddenCompanies.map((c) => (
            <form key={c.id} action={setCompanyHidden.bind(null, c.slug, false)}>
              <SubmitButton variant="outline" size="sm" className="h-7">
                <Eye className="h-3.5 w-3.5" /> Mostrar {c.name}
              </SubmitButton>
            </form>
          ))}
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Faturado desde a abertura" value={formatBRL(total.faturadoTotal)} className="col-span-2 md:col-span-1" />
        <Kpi label={`Faturado em ${mes.split(" ")[0].toLowerCase()}`} value={formatBRL(total.faturadoMes)} />
        <Kpi label="A receber no mês" value={formatBRL(total.aReceberMes)} hint={total.emAtraso ? `${formatBRL(total.emAtraso)} em atraso` : undefined} />
        <Kpi label="MRR (recorrência)" value={formatBRL(total.mrr)} />
        <Kpi label="Clientes ativos" value={formatNumber(total.ativos)} />
        <Kpi label="Serviços finalizados" value={formatNumber(total.finalizados)} />
      </section>

      <section className={`mt-6 grid gap-4 md:grid-cols-2 ${perCompany.length >= 4 ? "xl:grid-cols-4" : perCompany.length === 3 ? "xl:grid-cols-3" : ""}`}>
        {perCompany.map(({ company, summary }) => {
          if (!isBrandSlug(company.slug)) return null;
          const companyHealth = healthCounts(health.filter((h) => h.companyId === company.id));
          return (
            <div key={company.id} data-brand={company.slug} className="relative">
            <form action={setCompanyHidden.bind(null, company.slug, true)} className="absolute right-11 top-4 z-10">
              <SubmitButton variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground">
                <EyeOff className="h-3.5 w-3.5" />
                <span className="sr-only">Ocultar {company.name} dos resultados</span>
              </SubmitButton>
            </form>
            <Link
              href={`/${company.slug}`}
              title={`Abrir ${company.name}`}
              className="group relative block h-full overflow-hidden rounded-lg border border-border bg-card p-5 shadow-sm transition hover:border-brand"
            >
              <span className="absolute inset-x-0 top-0 h-1 bg-brand" aria-hidden />
              <div className="flex h-12 items-center justify-between">
                <BrandLogo slug={company.slug} height={logoHeight(company.slug, 26)} />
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
            </div>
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
            <RevenueChart data={revenue} slugs={visibleSlugs} />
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
