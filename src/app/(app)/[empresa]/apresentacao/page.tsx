import { Play } from "lucide-react";
import { saveDeck } from "@/app/actions/deck";
import { DeckEditor } from "@/components/deck/deck-editor";
import { PageHeader } from "@/components/kpi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getDeck, getDeckLiveNumbers } from "@/lib/data/deck";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Apresentação comercial" };

export default async function CompanyDeckPage({ params }: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  const { company, brand } = await getCompanyOr404(empresa);
  const [deck, live] = await Promise.all([getDeck(company.id, brand.slug), getDeckLiveNumbers(company.id)]);

  return (
    <>
      <PageHeader
        title="Apresentação comercial"
        description={
          deck.saved
            ? `Texto base salvo${deck.updatedAt ? ` em ${formatDate(deck.updatedAt)}` : ""}. Edite abaixo e apresente em tela cheia.`
            : "Rascunho inicial: revise os textos, salve e apresente para seus prospects."
        }
      />

      <form action={`/${empresa}/apresentacao/apresentar`} method="get" className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-brand bg-brand-soft p-4">
        <div className="min-w-[240px] flex-1">
          <label htmlFor="para" className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Preparado para (nome do prospect, opcional)
          </label>
          <Input id="para" name="para" defaultValue={deck.lastProspectName} placeholder="Ex.: Clínica Faria" />
        </div>
        <Button type="submit">
          <Play className="h-4 w-4" /> Apresentar em tela cheia
        </Button>
        <p className="w-full text-xs text-muted-foreground">
          No modo apresentação: setas ← → para navegar, F para tela cheia, “Ajustar proposta” para mudar valores na hora e “Exportar PDF” para salvar em 16:9.
        </p>
      </form>

      <DeckEditor action={saveDeck.bind(null, empresa)} d={deck.content} live={live} />
    </>
  );
}
