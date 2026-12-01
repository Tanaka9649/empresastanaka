import { DeckPresenter } from "@/components/deck/presenter";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getDeck, getDeckLiveNumbers } from "@/lib/data/deck";
import { TZ } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Apresentação" };

export default async function PresentPage({ params, searchParams }: { params: Promise<{ empresa: string }>; searchParams: Promise<{ para?: string }> }) {
  const { empresa } = await params;
  const { para } = await searchParams;
  const { company, brand } = await getCompanyOr404(empresa);
  const [deck, live] = await Promise.all([getDeck(company.id, brand.slug), getDeckLiveNumbers(company.id)]);
  const dateLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, month: "long", year: "numeric" }).format(new Date());
  return (
    <DeckPresenter
      slug={brand.slug}
      base={deck.content}
      live={live}
      initialProspect={para?.slice(0, 120) ?? ""}
      dateLabel={dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}
    />
  );
}
