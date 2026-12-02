"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/lib/db";
import { BRANDS, isBrandSlug } from "@/lib/brands";
import { getCompanyOr404 } from "@/lib/data/companies";
import { RESULT_SLIDES, autoSummary, deckPeriod, getClientResults, readDeckContent, resultsForAi } from "@/lib/data/results";
import { applyDiagnosis, parseDiagnosis } from "@/lib/diagnosis";
import { linesToList } from "@/lib/deck";
import { formatDate } from "@/lib/format";
import { parsePeriod } from "@/lib/period";
import { N8N_PATHS, callN8n } from "@/lib/n8n";
import type { ActionState } from "./clients";

const { presentationDecks, clients } = schema;
const cut = (v: FormDataEntryValue | null, max = 2000) => String(v ?? "").trim().slice(0, max);

async function ownClient(slug: string, clientId: string) {
  if (!isBrandSlug(slug)) throw new Error("Empresa inválida");
  const { company, brand } = await getCompanyOr404(slug);
  const client = await getDb().query.clients.findFirst({ where: and(eq(clients.id, clientId), eq(clients.companyId, company.id)) });
  if (!client) throw new Error("Cliente não encontrado");
  return { company, brand, client };
}

async function ownDeck(slug: string, deckId: string) {
  const { company, brand } = await getCompanyOr404(slug);
  const deck = await getDb().query.presentationDecks.findFirst({ where: and(eq(presentationDecks.id, deckId), eq(presentationDecks.companyId, company.id)) });
  if (!deck) throw new Error("Apresentação não encontrada");
  const client = await getDb().query.clients.findFirst({ where: eq(clients.id, deck.clientId) });
  if (!client) throw new Error("Cliente não encontrado");
  return { company, brand, deck, client };
}

const tabUrl = (slug: string, clientId: string, deckId?: string) =>
  `/${slug}/clientes/${clientId}?aba=apresentacao${deckId ? `&deck=${deckId}` : ""}`;

/** Cria uma apresentação de resultados para o período escolhido, já com o resumo automático */
export async function createResultsDeck(slug: string, clientId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const { company, brand, client } = await ownClient(slug, clientId);
  const period = parsePeriod({ periodo: cut(fd.get("periodo"), 20), de: cut(fd.get("de"), 10), ate: cut(fd.get("ate"), 10) });
  if (cut(fd.get("periodo"), 20) === "custom" && period.preset !== "custom") return { error: "Confira as datas: o início precisa ser antes do fim." };
  const results = await getClientResults(client, brand.slug, period);
  const [row] = await getDb()
    .insert(presentationDecks)
    .values({
      companyId: company.id,
      clientId: client.id,
      periodStart: period.from,
      periodEnd: period.to,
      executiveSummary: autoSummary(results, client.name),
      slides: { title: "Relatório de resultados", highlights: [], attention: [], nextSteps: [], hidden: [] },
    })
    .returning({ id: presentationDecks.id });
  revalidatePath(tabUrl(slug, clientId).split("?")[0]);
  redirect(tabUrl(slug, clientId, row.id));
}

/** Salva os textos e quais slides entram */
export async function saveResultsDeck(slug: string, deckId: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const { deck } = await ownDeck(slug, deckId);
  const c = readDeckContent(deck.slides);
  const nextSteps = linesToList(cut(fd.get("nextSteps"), 4000)).slice(0, 12);
  const hidden = RESULT_SLIDES.filter((s) => s.id !== "capa" && fd.get(`slide_${s.id}`) !== "on").map((s) => s.id);
  await getDb()
    .update(presentationDecks)
    .set({
      executiveSummary: cut(fd.get("summary"), 6000) || null,
      nextSteps: nextSteps.join("\n") || null,
      slides: {
        ...c,
        title: cut(fd.get("title"), 120) || "Relatório de resultados",
        highlights: linesToList(cut(fd.get("highlights"), 4000)).slice(0, 12),
        attention: linesToList(cut(fd.get("attention"), 4000)).slice(0, 12),
        nextSteps,
        hidden,
      },
      updatedAt: new Date(),
    })
    .where(eq(presentationDecks.id, deckId));
  revalidatePath("/", "layout");
  return { ok: "Apresentação salva." };
}

export async function deleteResultsDeck(slug: string, deckId: string) {
  const { deck } = await ownDeck(slug, deckId);
  await getDb().delete(presentationDecks).where(eq(presentationDecks.id, deckId));
  revalidatePath("/", "layout");
  redirect(tabUrl(slug, deck.clientId));
}

/**
 * "Gerar Diagnóstico com IA": envia os números do período ao n8n (tmc-diagnostico-ia), que aciona o agente do Hermes.
 * Se o n8n responder na hora com o diagnóstico, ele já entra na apresentação; senão fica "aguardando" até o
 * agente devolver em POST /api/webhooks/diagnostico.
 */
export async function requestDiagnosis(slug: string, deckId: string): Promise<ActionState> {
  const { company, brand, deck, client } = await ownDeck(slug, deckId);
  const c = readDeckContent(deck.slides);
  const period = deckPeriod(deck.periodStart, deck.periodEnd);
  const results = await getClientResults(client, brand.slug, period);
  const agent = BRANDS[brand.slug].diagnosticAgent;

  const payload = {
    evento: "diagnostico_ia",
    deck_id: deck.id,
    agente: agent,
    empresa: { slug: brand.slug, nome: brand.name, segmento: company.segment },
    cliente: { id: client.id, nome: client.name, segmento: client.segment, cidade: client.city, mensalidade: client.monthlyFee },
    periodo_label: `${formatDate(period.from)} a ${formatDate(period.to)}`,
    resumo_automatico: autoSummary(results, client.name),
    numeros: resultsForAi(results),
    instrucoes:
      "Escreva em português do Brasil, tom profissional e direto, para ser apresentado ao cliente. Responda em JSON com: " +
      "resumo (2 a 4 frases), destaques (lista), atencao (lista de pontos de atenção) e proximos_passos (lista de ações). " +
      "Use apenas os números enviados; compare com o período anterior quando houver.",
    retorno: { endpoint: "/api/webhooks/diagnostico", deck_id: deck.id },
  };

  const requestedAt = new Date().toISOString();
  const r = await callN8n(N8N_PATHS.diagnosticoIa, payload, { action: "diagnostico-ia", agent, companyId: company.id, clientId: client.id });
  const db = getDb();

  if (!r.ok) {
    await db
      .update(presentationDecks)
      .set({ slides: { ...c, ai: { status: "erro", requestedAt, error: r.error ?? "Falha no n8n", agent } }, updatedAt: new Date() })
      .where(eq(presentationDecks.id, deck.id));
    revalidatePath("/", "layout");
    return { error: `Não foi possível gerar o diagnóstico: ${r.error}` };
  }

  const parsed = parseDiagnosis(r.response);
  if (parsed) {
    await applyDiagnosis(deck.id, parsed, agent);
    revalidatePath("/", "layout");
    return { ok: "Diagnóstico gerado e aplicado. Revise os textos antes de apresentar." };
  }
  await db
    .update(presentationDecks)
    .set({ slides: { ...c, ai: { status: "pendente", requestedAt, error: null, agent } }, updatedAt: new Date() })
    .where(eq(presentationDecks.id, deck.id));
  revalidatePath("/", "layout");
  return { ok: "Pedido enviado ao agente. O diagnóstico aparece aqui assim que ele responder (atualize a página em instantes)." };
}
