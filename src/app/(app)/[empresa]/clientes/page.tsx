import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { Plus } from "lucide-react";
import { createClient } from "@/app/actions/clients";
import { ClientForm } from "@/components/client-form";
import { CONTRACT_STATUS } from "@/lib/labels";
import { HealthBadge } from "@/components/health";
import { EmptyState, PageHeader } from "@/components/kpi";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getDb, schema } from "@/lib/db";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getClientsHealth } from "@/lib/data/health";
import { formatBRL, formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ClientsPage({ params }: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  const { company, brand } = await getCompanyOr404(empresa);
  const db = getDb();
  const [clients, ltv, health] = await Promise.all([
    db.query.clients.findMany({
      where: eq(schema.clients.companyId, company.id),
      orderBy: [desc(schema.clients.isFixed), schema.clients.name],
    }),
    db
      .select({ clientId: schema.contractsPayments.clientId, total: sql<number>`COALESCE(SUM(${schema.contractsPayments.amount}),0)::float8` })
      .from(schema.contractsPayments)
      .where(sql`${schema.contractsPayments.companyId} = ${company.id} AND ${schema.contractsPayments.status} = 'pago'`)
      .groupBy(schema.contractsPayments.clientId),
    getClientsHealth(company.id),
  ]);
  const ltvMap = new Map(ltv.map((r) => [r.clientId, Number(r.total)]));
  const healthMap = new Map(health.map((h) => [h.clientId, h]));
  const isFms = brand.slug === "fecha-mais-solar";

  return (
    <>
      <PageHeader
        title="Clientes"
        description={
          isFms
            ? "Clientes fixos da Fecha Mais Solar: Free Energy, CK Energia Solar e E-Sol. Abra o cliente para ver Meta Ads e formulários."
            : brand.slug === "tangent"
              ? "Clientes B2B de automação. As vendas de cursos ficam no Dashboard e a comunidade no menu Comunidade."
              : brand.slug === "rasant"
                ? "Abra o cliente para ver vendas do Bling, calculadora de margem, documentos e pagamentos."
                : "Abra o cliente para ver Meta Ads, formulários, documentos e pagamentos."
        }
      />

      <Card>
        <CardContent className="p-0">
          {clients.length === 0 ? (
            <div className="p-5">
              {brand.slug === "tangent" ? (
                <EmptyState
                  title="Automação B2B: nenhuma empresa cadastrada ainda"
                  description="Esta área fica pronta para quando você começar a vender automação para outras empresas. Cadastre a primeira abaixo para acompanhar contrato, pagamentos, tarefas e documentos."
                />
              ) : (
                <EmptyState title="Nenhum cliente cadastrado" description="Cadastre o primeiro cliente abaixo para começar a acompanhar MRR, pagamentos e saúde." />
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="px-5 py-3 font-medium">Cliente</th>
                    <th className="px-3 py-3 font-medium">Contrato</th>
                    <th className="px-3 py-3 text-right font-medium">Mensal</th>
                    <th className="px-3 py-3 font-medium">Vencimento</th>
                    <th className="px-3 py-3 font-medium">Início</th>
                    <th className="px-3 py-3 text-right font-medium">LTV</th>
                    <th className="px-5 py-3 font-medium">Saúde</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {clients.map((c) => {
                    const h = healthMap.get(c.id);
                    return (
                      <tr key={c.id} className="transition hover:bg-muted/60">
                        <td className="px-5 py-3">
                          <Link href={`/${empresa}/clientes/${c.id}`} className="font-medium hover:underline">
                            {c.name}
                          </Link>
                          <div className="mt-0.5 flex gap-1.5">
                            {c.isFixed && <Badge tone="brand">Fixo</Badge>}
                            {c.isDemo && <Badge>Demonstração</Badge>}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={c.contractStatus === "ativo" ? "ok" : c.contractStatus === "cancelado" ? "bad" : "neutral"}>
                            {CONTRACT_STATUS[c.contractStatus] ?? c.contractStatus}
                          </Badge>
                        </td>
                        <td className="num px-3 py-3 text-right">{c.monthlyFee ? formatBRL(c.monthlyFee) : "—"}</td>
                        <td className="px-3 py-3 text-muted-foreground">{c.dueDay ? `Dia ${c.dueDay}` : "—"}</td>
                        <td className="px-3 py-3 text-muted-foreground">{formatDate(c.contractStart)}</td>
                        <td className="num px-3 py-3 text-right">{formatBRL(ltvMap.get(c.id) ?? 0)}</td>
                        <td className="px-5 py-3">{h ? <HealthBadge status={h.status} manual={!!h.manual} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <details className="group mt-6 rounded-lg border border-border bg-card shadow-sm" open={clients.length === 0}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 text-sm font-semibold">
          <Plus className="h-4 w-4 text-brand transition group-open:rotate-45" />
          Novo cliente
        </summary>
        <div className="border-t border-border p-5">
          <ClientForm
            action={createClient.bind(null, empresa)}
            submitLabel="Cadastrar cliente"
            showMeta={brand.slug === "fecha-mais-solar" || brand.slug === "realce"}
            showBling={brand.slug === "rasant"}
          />
        </div>
      </details>
    </>
  );
}
