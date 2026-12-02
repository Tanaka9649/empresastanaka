import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { ArrowLeft, Bot, Clock, MonitorPlay, Trash2 } from "lucide-react";
import { createResultsDeck, deleteResultsDeck, requestDiagnosis, saveResultsDeck } from "@/app/actions/results";
import { ConfirmSubmit } from "@/components/action-forms";
import { DiagnosisButton, NewResultsDeckForm, ResultsDeckEditor } from "@/components/results/results-forms";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb, schema } from "@/lib/db";
import type { BrandSlug } from "@/lib/brands";
import { RESULT_SLIDES, autoSummary, deckPeriod, getClientResults, readDeckContent, reportKind } from "@/lib/data/results";
import { formatDate, TZ } from "@/lib/format";

type Client = typeof schema.clients.$inferSelect;

const dt = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d) : "—";

function AiBadge({ status, at }: { status?: string; at: Date | null }) {
  if (status === "pendente") return <Badge tone="warn">IA: aguardando o agente</Badge>;
  if (status === "erro") return <Badge tone="bad">IA: falhou</Badge>;
  if (at) return <Badge tone="ok">Diagnóstico IA · {dt(at)}</Badge>;
  return <Badge>Sem diagnóstico IA</Badge>;
}

export async function ResultsTab({ slug, companyId, client, deckId }: { slug: BrandSlug; companyId: number; client: Client; deckId?: string }) {
  const db = getDb();
  const base = `/${slug}/clientes/${client.id}?aba=apresentacao`;

  if (deckId && /^[0-9a-f-]{36}$/i.test(deckId)) {
    const deck = await db.query.presentationDecks.findFirst({
      where: and(eq(schema.presentationDecks.id, deckId), eq(schema.presentationDecks.clientId, client.id), eq(schema.presentationDecks.companyId, companyId)),
    });
    if (deck) {
      const c = readDeckContent(deck.slides);
      const results = await getClientResults(client, slug, deckPeriod(deck.periodStart, deck.periodEnd));
      const kind = reportKind(slug);
      const slides = RESULT_SLIDES.filter((s) => s.kinds.includes(kind)).map((s) => ({ id: s.id, label: s.label, on: !c.hidden.includes(s.id), locked: s.id === "capa" }));
      return (
        <div className="space-y-5">
          <Link href={base} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Todas as apresentações
          </Link>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>
                  Apresentação de resultados · {formatDate(deck.periodStart)} a {formatDate(deck.periodEnd)}
                </CardTitle>
                <CardDescription className="mt-1 flex flex-wrap items-center gap-2">
                  <AiBadge status={c.ai?.status} at={deck.aiGeneratedAt} />
                  <span>Atualizada em {dt(deck.updatedAt)}</span>
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                <DiagnosisButton action={requestDiagnosis.bind(null, slug, deck.id)} label={deck.aiGeneratedAt ? "Gerar diagnóstico de novo" : "Gerar Diagnóstico com IA"} />
                <Link href={`/${slug}/resultados/${deck.id}`} className={buttonClass("primary", "md")}>
                  <MonitorPlay className="h-4 w-4" /> Apresentar / PDF
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {c.ai?.status === "pendente" && (
                <p className="mb-4 flex items-center gap-2 rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-xs">
                  <Clock className="h-4 w-4 text-warn" /> Pedido enviado em {dt(c.ai.requestedAt ? new Date(c.ai.requestedAt) : null)}. Assim que o agente responder, os textos abaixo são preenchidos.
                </p>
              )}
              {c.ai?.status === "erro" && c.ai.error && <p className="mb-4 rounded-md border border-bad/40 bg-bad/10 px-3 py-2 text-xs">Último pedido falhou: {c.ai.error}</p>}
              <ResultsDeckEditor
                key={`${deck.aiGeneratedAt?.toISOString() ?? "manual"}-${c.ai?.status ?? ""}`}
                action={saveResultsDeck.bind(null, slug, deck.id)}
                title={c.title}
                summary={deck.executiveSummary ?? ""}
                highlights={c.highlights}
                attention={c.attention}
                nextSteps={c.nextSteps.length ? c.nextSteps : (deck.nextSteps ?? "").split("\n").filter(Boolean)}
                slides={slides}
                autoText={autoSummary(results, client.name)}
              />
              <form action={deleteResultsDeck.bind(null, slug, deck.id)} className="mt-6 border-t border-border pt-4">
                <ConfirmSubmit message="Excluir esta apresentação?" variant="ghost">
                  <Trash2 className="h-4 w-4" /> Excluir apresentação
                </ConfirmSubmit>
              </form>
            </CardContent>
          </Card>
        </div>
      );
    }
  }

  const decks = await db.query.presentationDecks.findMany({
    where: and(eq(schema.presentationDecks.clientId, client.id), eq(schema.presentationDecks.companyId, companyId)),
    orderBy: [desc(schema.presentationDecks.periodEnd), desc(schema.presentationDecks.createdAt)],
    limit: 50,
  });

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Apresentação de resultados</CardTitle>
            <CardDescription>Escolha o período: os números entram sozinhos. Depois gere o diagnóstico com IA, revise e apresente em tela cheia ou exporte em PDF.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <NewResultsDeckForm action={createResultsDeck.bind(null, slug, client.id)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Apresentações deste cliente</CardTitle>
            <CardDescription>{decks.length ? `${decks.length} apresentação(ões)` : "Nenhuma ainda"}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {decks.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Crie a primeira apresentação acima.</p>
          ) : (
            <ul className="-mx-5 divide-y divide-border">
              {decks.map((d) => {
                const c = readDeckContent(d.slides);
                return (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <Link href={`${base}&deck=${d.id}`} className="font-medium hover:text-brand">
                        {formatDate(d.periodStart)} a {formatDate(d.periodEnd)}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{c.title || "Relatório de resultados"}</span>·<span>atualizada {dt(d.updatedAt)}</span>
                        {d.aiGeneratedAt && (
                          <span className="inline-flex items-center gap-1 text-ok">
                            <Bot className="h-3 w-3" /> com diagnóstico IA
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Link href={`${base}&deck=${d.id}`} className={buttonClass("outline", "sm")}>
                        Editar
                      </Link>
                      <Link href={`/${slug}/resultados/${d.id}`} className={buttonClass("primary", "sm")}>
                        <MonitorPlay className="h-4 w-4" /> Apresentar
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
