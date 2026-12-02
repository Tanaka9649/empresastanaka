import { notFound } from "next/navigation";
import { asc, desc } from "drizzle-orm";
import { CalendarDays, CheckCircle2, ExternalLink, Plus, Trash2 } from "lucide-react";
import { deleteCommunityUpdate, saveCommunityUpdate, setCommunityStatus } from "@/app/actions/community";
import { ConfirmSubmit, SubmitButton } from "@/components/action-forms";
import { CommunityForm } from "@/components/community-form";
import { COMMUNITY_KINDS } from "@/lib/labels";
import { Kpi, PageHeader } from "@/components/kpi";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb, schema } from "@/lib/db";
import { getCompanyOr404 } from "@/lib/data/companies";
import { currentMonth, formatDate, monthBounds, todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Comunidade" };

const KIND = Object.fromEntries(COMMUNITY_KINDS.map((k) => [k.id, k.label]));
const STATUS: Record<string, { label: string; tone: "neutral" | "warn" | "ok" }> = {
  planejado: { label: "Planejado", tone: "neutral" },
  em_producao: { label: "Em produção", tone: "warn" },
  publicado: { label: "Publicado", tone: "ok" },
};

export default async function CommunityPage({ params }: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (empresa !== "tangent") notFound();
  const { company } = await getCompanyOr404(empresa);
  const u = schema.communityUpdates;
  const [upcoming, published] = await Promise.all([
    getDb().query.communityUpdates.findMany({
      where: (t, { and, eq: e, ne }) => and(e(t.companyId, company.id), ne(t.status, "publicado")),
      orderBy: [asc(u.scheduledFor), asc(u.createdAt)],
    }),
    getDb().query.communityUpdates.findMany({
      where: (t, { and, eq: e }) => and(e(t.companyId, company.id), e(t.status, "publicado")),
      orderBy: [desc(u.publishedAt), desc(u.createdAt)],
      limit: 60,
    }),
  ]);
  const today = todayISO();
  const { start, end } = monthBounds(currentMonth());
  const publishedMonth = published.filter((p) => p.publishedAt && p.publishedAt >= start && p.publishedAt <= end).length;
  const late = upcoming.filter((p) => p.scheduledFor && p.scheduledFor < today).length;

  return (
    <>
      <PageHeader title="Comunidade (Cakto)" description="Calendário editorial e histórico de entregas da comunidade: aulas, módulos, lives e comunicados" />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Próximas entregas" value={String(upcoming.length)} tone="brand" />
        <Kpi label="Atrasadas" value={String(late)} tone={late ? "bad" : "default"} />
        <Kpi label="Publicadas no mês" value={String(publishedMonth)} />
        <Kpi label="Total publicado" value={String(published.length)} />
      </section>

      <details className="group mt-6 rounded-lg border border-border bg-card shadow-sm" open={upcoming.length === 0}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold">
          <Plus className="h-4 w-4 text-brand transition group-open:rotate-45" /> Planejar atualização
        </summary>
        <div className="border-t border-border p-5">
          <CommunityForm action={saveCommunityUpdate.bind(null, null)} submit="Adicionar ao calendário" />
        </div>
      </details>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-brand" /> Calendário editorial
              </CardTitle>
              <CardDescription>Planejado e em produção, por data</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">Nada planejado. Use “Planejar atualização”.</p>
            ) : (
              <ul className="divide-y divide-border">
                {upcoming.map((it) => {
                  const isLate = !!it.scheduledFor && it.scheduledFor < today;
                  return (
                    <li key={it.id} className="py-3">
                      <div className="flex flex-wrap items-start gap-3">
                        <div className="w-14 shrink-0 rounded-md bg-brand-soft py-1 text-center">
                          <p className="num text-base font-semibold leading-none text-brand">{it.scheduledFor ? it.scheduledFor.slice(8, 10) : "—"}</p>
                          <p className="text-[10px] uppercase text-muted-foreground">{it.scheduledFor ? formatDate(it.scheduledFor).slice(3, 5) + "/" + it.scheduledFor.slice(2, 4) : "sem data"}</p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{it.title}</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <Badge>{KIND[it.kind] ?? it.kind}</Badge>
                            <Badge tone={STATUS[it.status]?.tone}>{STATUS[it.status]?.label ?? it.status}</Badge>
                            {isLate && <Badge tone="bad">Atrasada</Badge>}
                            {it.isDemo && <Badge>Demonstração</Badge>}
                          </div>
                          {it.description && <p className="mt-1 text-xs text-muted-foreground">{it.description}</p>}
                        </div>
                        <div className="flex items-center gap-1">
                          {it.status === "planejado" && (
                            <form action={setCommunityStatus.bind(null, it.id, "em_producao")}>
                              <SubmitButton variant="ghost" size="sm">
                                Produzir
                              </SubmitButton>
                            </form>
                          )}
                          <form action={setCommunityStatus.bind(null, it.id, "publicado")}>
                            <SubmitButton variant="outline" size="sm">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Publicado
                            </SubmitButton>
                          </form>
                          <form action={deleteCommunityUpdate.bind(null, it.id)}>
                            <ConfirmSubmit message="Excluir esta atualização?" size="icon" className="h-8 w-8">
                              <Trash2 className="h-3.5 w-3.5" />
                              <span className="sr-only">Excluir</span>
                            </ConfirmSubmit>
                          </form>
                        </div>
                      </div>
                      <details className="mt-2 pl-[68px]">
                        <summary className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">Editar</summary>
                        <div className="mt-2">
                          <CommunityForm
                            action={saveCommunityUpdate.bind(null, it.id)}
                            v={{ kind: it.kind, title: it.title, description: it.description, scheduledFor: it.scheduledFor, status: it.status, link: it.link }}
                            submit="Salvar"
                          />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Histórico de entregas</CardTitle>
              <CardDescription>O que já foi publicado na comunidade</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {published.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">Nenhuma entrega publicada ainda.</p>
            ) : (
              <ol className="space-y-3 border-l border-border pl-4">
                {published.map((it) => (
                  <li key={it.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-ok" />
                    <p className="text-[11px] text-muted-foreground">
                      {formatDate(it.publishedAt)} · {KIND[it.kind] ?? it.kind}
                    </p>
                    <p className="text-sm font-medium">
                      {it.link ? (
                        <a href={it.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                          {it.title} <ExternalLink className="h-3 w-3 text-muted-foreground" />
                        </a>
                      ) : (
                        it.title
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
