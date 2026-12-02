import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { SlideShow } from "@/components/results/slide-show";
import { buildResultSlides } from "@/components/results/result-slides";
import { getDb, schema } from "@/lib/db";
import { getCompanyOr404 } from "@/lib/data/companies";
import { autoSummary, deckPeriod, getClientResults, readDeckContent } from "@/lib/data/results";
import { TZ, formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Apresentação de resultados" };

export default async function ResultsPresentPage({ params }: { params: Promise<{ empresa: string; deckId: string }> }) {
  const { empresa, deckId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(deckId)) notFound();
  const { company, brand } = await getCompanyOr404(empresa);
  const db = getDb();
  const deck = await db.query.presentationDecks.findFirst({ where: and(eq(schema.presentationDecks.id, deckId), eq(schema.presentationDecks.companyId, company.id)) });
  if (!deck) notFound();
  const client = await db.query.clients.findFirst({ where: eq(schema.clients.id, deck.clientId) });
  if (!client) notFound();

  const content = readDeckContent(deck.slides);
  if (!content.nextSteps.length && deck.nextSteps) content.nextSteps = deck.nextSteps.split("\n").filter(Boolean);
  const results = await getClientResults(client, brand.slug, deckPeriod(deck.periodStart, deck.periodEnd));
  const periodLabel = `${formatDate(deck.periodStart)} a ${formatDate(deck.periodEnd)}`;
  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "long", year: "numeric" }).format(new Date());

  const slides = buildResultSlides({
    slug: brand.slug,
    clientName: client.name,
    periodLabel,
    results,
    content,
    summary: deck.executiveSummary?.trim() || autoSummary(results, client.name),
    dateLabel: date,
  });

  return (
    <SlideShow
      slides={slides}
      backHref={`/${empresa}/clientes/${client.id}?aba=apresentacao`}
      editHref={`/${empresa}/clientes/${client.id}?aba=apresentacao&deck=${deck.id}`}
      docTitle={`Resultados ${client.name} — ${periodLabel.replace(/\//g, "-")}`}
    />
  );
}
