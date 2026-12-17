import { AtendimentoCliente } from "@/components/atendimento/atendimento-cliente";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { Check, RotateCcw, Trash2, X } from "lucide-react";
import { clearManualHealth, deleteClient, setManualHealth, updateClient } from "@/app/actions/clients";
import { addPayment, cancelPayment, deletePayment, markPaymentPaid, markPaymentPending } from "@/app/actions/payments";
import { ConfirmSubmit, HealthOverrideForm, PaymentForm, SubmitButton } from "@/components/action-forms";
import { ClientForm } from "@/components/client-form";
import { CONTRACT_STATUS } from "@/lib/labels";
import { HealthBadge, HealthDot } from "@/components/health";
import { Kpi, PageHeader } from "@/components/kpi";
import { ClientTabsNav, clientTabs } from "@/components/client-tabs/tabs-nav";
import { MetaTab } from "@/components/client-tabs/meta-tab";
import { FormsTab } from "@/components/client-tabs/forms-tab";
import { PatientsTab } from "@/components/client-tabs/patients-tab";
import { BlingTab } from "@/components/client-tabs/bling-tab";
import { ResultsTab } from "@/components/client-tabs/results-tab";
import { CalculatorSection } from "@/components/calculator/section";
import { PeriodFilter } from "@/components/reports/period-filter";
import { parsePeriod } from "@/lib/period";
import { DocForm } from "@/components/docs/doc-form";
import { DocList } from "@/components/docs/doc-list";
import { UrgentTaskList } from "@/components/task-list";
import { addDocument } from "@/app/actions/docs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb, schema } from "@/lib/db";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getClientsHealth } from "@/lib/data/health";
import { formatBRL, formatDate, todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cliente" };

const KIND: Record<string, string> = { mensalidade: "Mensalidade", avulso: "Serviço avulso", setup: "Setup", outro: "Outro" };

type SP = { aba?: string; periodo?: string; de?: string; ate?: string; deck?: string };

export default async function ClientDetailPage({ params, searchParams }: { params: Promise<{ empresa: string; id: string }>; searchParams: Promise<SP> }) {
  const { empresa, id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { company, brand } = await getCompanyOr404(empresa);
  const db = getDb();
  const client = await db.query.clients.findFirst({ where: and(eq(schema.clients.id, id), eq(schema.clients.companyId, company.id)) });
  if (!client) notFound();

  const tabs = clientTabs(brand.slug, !!client.crmTemplate);
  const aba = tabs.some((t) => t.id === sp.aba) ? sp.aba! : "geral";
  const base = `/${empresa}/clientes/${id}`;
  const keep = { periodo: sp.periodo, de: sp.de, ate: sp.ate };
  const headerEl = (
      <PageHeader
      title={
        <span className="flex flex-wrap items-center gap-3">
          {client.name}
          <Badge tone={client.contractStatus === "ativo" ? "ok" : "neutral"}>{CONTRACT_STATUS[client.contractStatus] ?? client.contractStatus}</Badge>
          {client.isFixed && <Badge tone="brand">Cliente fixo</Badge>}
          {client.isDemo && <Badge>Demonstração</Badge>}
        </span>
      }
      description={[client.segment, client.city, client.contactName].filter(Boolean).join(" · ") || undefined}
    />
  );

  if (aba !== "geral") {
    const tab = tabs.find((t) => t.id === aba)!;
    const period = parsePeriod(sp);
    return (
      <>
        {headerEl}
        <ClientTabsNav tabs={tabs} active={aba} base={base} keep={keep} />
        {tab.period && (
          <div className="mb-5">
            <PeriodFilter preset={period.preset} from={period.from} to={period.to} label={`${formatDate(period.from)} a ${formatDate(period.to)}`} />
          </div>
        )}
        {aba === "leads" && <PatientsTab client={client} />}
        {aba === "atendimento" && <AtendimentoCliente empresa={brand.slug} clientId={id} />}
        {aba === "trafego" && <MetaTab slug={brand.slug} clientId={id} period={period} hasAccount={!!client.metaAdAccountId} />}
        {aba === "formularios" && <FormsTab slug={brand.slug} clientId={id} clientName={client.name} period={period} />}
        {aba === "vendas" && <BlingTab slug={brand.slug} clientId={id} clientName={client.name} period={period} hasRef={!!client.blingAccountRef} />}
        {aba === "calculadora" && <CalculatorSection companyId={company.id} clientId={id} slug={brand.slug} />}
        {aba === "apresentacao" && <ResultsTab slug={brand.slug} companyId={company.id} client={client} deckId={sp.deck} />}
      </>
    );
  }

  const showDocs = true;
  const [payments, health, docs, openTasks] = await Promise.all([
    db.query.contractsPayments.findMany({
      where: eq(schema.contractsPayments.clientId, id),
      orderBy: [desc(schema.contractsPayments.dueDate), desc(schema.contractsPayments.createdAt)],
    }),
    getClientsHealth(company.id).then((l) => l.find((h) => h.clientId === id)),
    showDocs
      ? db.query.clientDocuments.findMany({ where: eq(schema.clientDocuments.clientId, id), orderBy: [desc(schema.clientDocuments.createdAt)] })
      : Promise.resolve([]),
    db.query.tasks.findMany({
      where: and(eq(schema.tasks.clientId, id), ne(schema.tasks.status, "concluido")),
      orderBy: [asc(schema.tasks.dueDate)],
      limit: 8,
    }),
  ]);
  const today = todayISO();
  const paid = payments.filter((p) => p.status === "pago").reduce((a, p) => a + p.amount, 0);
  const pending = payments.filter((p) => p.status === "pendente").reduce((a, p) => a + p.amount, 0);
  const late = payments.filter((p) => p.status === "pendente" && p.dueDate && p.dueDate < today).reduce((a, p) => a + p.amount, 0);

  return (
    <>
      {headerEl}
      <ClientTabsNav tabs={tabs} active="geral" base={base} keep={keep} />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Valor mensal (MRR)" value={formatBRL(client.monthlyFee)} tone="brand" hint={client.dueDay ? `Vence todo dia ${client.dueDay}` : undefined} />
        <Kpi label="LTV (total pago)" value={formatBRL(paid)} />
        <Kpi label="Pendente" value={formatBRL(pending)} />
        <Kpi label="Em atraso" value={formatBRL(late)} tone={late > 0 ? "bad" : "default"} />
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Pagamentos e serviços</CardTitle>
              <CardDescription>Mensalidades, avulsos e setups deste cliente</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">Nenhum lançamento ainda.</p>
            ) : (
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="px-5 py-2 font-medium">Lançamento</th>
                      <th className="px-3 py-2 font-medium">Vencimento</th>
                      <th className="px-3 py-2 text-right font-medium">Valor</th>
                      <th className="px-3 py-2 font-medium">Situação</th>
                      <th className="px-5 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {payments.map((p) => {
                      const isLate = p.status === "pendente" && !!p.dueDate && p.dueDate < today;
                      return (
                        <tr key={p.id}>
                          <td className="px-5 py-2.5">
                            <p className="font-medium">{p.description ?? KIND[p.kind] ?? p.kind}</p>
                            <p className="text-xs text-muted-foreground">
                              {KIND[p.kind] ?? p.kind}
                              {p.referenceMonth && ` · ref. ${p.referenceMonth.slice(5, 7)}/${p.referenceMonth.slice(0, 4)}`}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-muted-foreground">{formatDate(p.dueDate)}</td>
                          <td className="num px-3 py-2.5 text-right font-medium">{formatBRL(p.amount)}</td>
                          <td className="px-3 py-2.5">
                            {p.status === "pago" ? (
                              <Badge tone="ok">Pago {formatDate(p.paidAt)}</Badge>
                            ) : p.status === "cancelado" ? (
                              <Badge>Cancelado</Badge>
                            ) : isLate ? (
                              <Badge tone="bad">Atrasado</Badge>
                            ) : (
                              <Badge tone="warn">Pendente</Badge>
                            )}
                          </td>
                          <td className="px-5 py-2.5">
                            <div className="flex justify-end gap-1">
                              {p.status === "pendente" && (
                                <form action={markPaymentPaid.bind(null, empresa, p.id)}>
                                  <SubmitButton variant="outline" size="sm">
                                    <Check className="h-3.5 w-3.5" /> Recebido
                                  </SubmitButton>
                                </form>
                              )}
                              {p.status === "pago" && (
                                <form action={markPaymentPending.bind(null, empresa, p.id)}>
                                  <SubmitButton variant="ghost" size="sm">
                                    <RotateCcw className="h-3.5 w-3.5" /> Desfazer
                                  </SubmitButton>
                                </form>
                              )}
                              {p.status === "pendente" && (
                                <form action={cancelPayment.bind(null, empresa, p.id)}>
                                  <SubmitButton variant="ghost" size="sm">
                                    <X className="h-3.5 w-3.5" /> Cancelar
                                  </SubmitButton>
                                </form>
                              )}
                              <form action={deletePayment.bind(null, empresa, p.id)}>
                                <ConfirmSubmit message="Excluir este lançamento?" size="icon" className="h-8 w-8">
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span className="sr-only">Excluir</span>
                                </ConfirmSubmit>
                              </form>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="mt-5 border-t border-border pt-5">
              <p className="mb-3 text-xs font-semibold">Novo lançamento</p>
              <PaymentForm action={addPayment.bind(null, empresa, id)} defaultAmount={client.monthlyFee || undefined} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Semáforo de saúde</CardTitle>
              <CardDescription>Automático, com ajuste manual opcional</CardDescription>
            </div>
            {health && <HealthBadge status={health.status} manual={!!health.manual} />}
          </CardHeader>
          <CardContent className="space-y-4">
            {health ? (
              <>
                <div className="rounded-md bg-muted p-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Leitura automática</p>
                  {health.reasons.length === 0 ? (
                    <p className="flex items-center gap-2 text-sm">
                      <HealthDot status="verde" /> Tudo em dia
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {health.reasons.map((r) => (
                        <li key={r.text} className="flex items-center gap-2 text-sm">
                          <HealthDot status={r.level} /> {r.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {health.manual && (
                  <div className="rounded-md border border-border p-3 text-sm">
                    <p className="text-xs font-medium text-muted-foreground">Ajuste manual ativo</p>
                    <p className="mt-1">{health.manual.reason}</p>
                    <form action={clearManualHealth.bind(null, empresa, id)} className="mt-2">
                      <SubmitButton variant="outline" size="sm">
                        Voltar para o automático
                      </SubmitButton>
                    </form>
                  </div>
                )}
                <HealthOverrideForm
                  key={`${client.healthManualStatus}-${client.healthManualAt?.toISOString() ?? ""}`}
                  action={setManualHealth.bind(null, empresa, id)}
                  current={client.healthManualStatus}
                  reason={client.healthManualReason}
                />
              </>
            ) : (
              <p className="text-xs text-muted-foreground">O semáforo acompanha clientes com contrato ativo ou pausado.</p>
            )}
          </CardContent>
        </Card>
      </section>

      <section className={`mt-6 grid gap-4 ${showDocs ? "xl:grid-cols-2" : ""}`}>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Tarefas em aberto</CardTitle>
              <CardDescription>Demandas deste cliente no gestor de projetos</CardDescription>
            </div>
            <Link href={`/${empresa}/projetos?cliente=${id}`} className="text-xs font-medium text-brand hover:underline">
              Ver no quadro
            </Link>
          </CardHeader>
          <CardContent>
            <UrgentTaskList
              tasks={openTasks.map((t) => ({
                id: t.id,
                title: t.title,
                dueDate: t.dueDate,
                priority: t.priority,
                status: t.status,
                assignee: t.assignee,
                companySlug: empresa,
                companyName: company.name,
                clientName: null,
                late: !!t.dueDate && t.dueDate < today,
              }))}
              emptyText="Nenhuma tarefa em aberto para este cliente."
            />
          </CardContent>
        </Card>
        {showDocs && (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Documentos</CardTitle>
                <CardDescription>Contratos, briefings, acessos e links do Drive</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <DocList slug={empresa} docs={docs} />
              <details className="rounded-md border border-border">
                <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">+ Adicionar documento</summary>
                <div className="border-t border-border p-3">
                  <DocForm action={addDocument.bind(null, empresa)} clients={[]} defaultClient={id} lockClient />
                </div>
              </details>
            </CardContent>
          </Card>
        )}
      </section>

      <Card className="mt-6">
        <CardHeader>
          <div>
            <CardTitle>Dados e contrato</CardTitle>
            <CardDescription>Valor mensal, vencimento, início/renovação e status</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ClientForm
            action={updateClient.bind(null, empresa, id)}
            client={client}
            submitLabel="Salvar alterações"
            showMeta={brand.slug === "fecha-mais-solar" || brand.slug === "realce"}
            showBling={brand.slug === "rasant"}
          />
          {!client.isFixed && (
            <form action={deleteClient.bind(null, empresa, id)} className="mt-6 border-t border-border pt-4">
              <ConfirmSubmit message={`Excluir ${client.name} e todos os dados ligados a ele? Isso não pode ser desfeito.`} variant="ghost">
                <Trash2 className="h-4 w-4 text-bad" /> <span className="text-bad">Excluir cliente</span>
              </ConfirmSubmit>
            </form>
          )}
        </CardContent>
      </Card>
    </>
  );
}
