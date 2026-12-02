import { Trash2 } from "lucide-react";
import { deleteSimulation } from "@/app/actions/marketplace";
import { ConfirmSubmit } from "@/components/action-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BrandSlug } from "@/lib/brands";
import { getFees, getSimulations } from "@/lib/data/marketplace";
import { formatBRL, formatDate } from "@/lib/format";
import type { CalcRow } from "@/lib/marketplaces";
import { MarketplaceCalculator } from "./calculator";

/** Calculadora + simulações salvas. Com clientId: dentro do cliente; sem: página geral (com seletor de cliente). */
export async function CalculatorSection({
  companyId,
  clientId,
  clients,
}: {
  companyId: number;
  clientId: string | null;
  slug: BrandSlug;
  clients?: { id: string; name: string }[];
}) {
  const [fees, sims] = await Promise.all([getFees(), getSimulations(companyId, clientId)]);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Calculadora de taxas e margem</CardTitle>
            <CardDescription>Shopee, Mercado Livre (Clássico e Premium), Magalu, Amazon e TikTok Shop lado a lado</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <MarketplaceCalculator fees={fees} clientId={clientId} clients={clients} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Simulações salvas{clientId ? " deste cliente" : " sem cliente"}</CardTitle>
            <CardDescription>Guardadas com as taxas vigentes no momento da simulação</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {sims.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">Nenhuma simulação salva ainda.</p>
          ) : (
            <ul className="divide-y divide-border">
              {sims.map((s) => {
                const rows = (s.results as CalcRow[]) ?? [];
                const best = rows.find((r) => r.channel === s.bestChannel);
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {s.productName} {s.sku && <span className="text-xs font-normal text-muted-foreground">· SKU {s.sku}</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Custo {formatBRL(s.cost)} · imposto {s.taxPct.toLocaleString("pt-BR")}%
                        {s.salePrice != null ? ` · preço ${formatBRL(s.salePrice)}` : ""}
                        {s.targetMarginPct != null ? ` · margem alvo ${s.targetMarginPct.toLocaleString("pt-BR")}%` : ""} · {formatDate(s.createdAt)}
                      </p>
                    </div>
                    {best && (
                      <Badge tone="ok">
                        Melhor: {best.label}
                        {best.profit != null ? ` · lucro ${formatBRL(best.profit)}` : best.suggested != null ? ` · ${formatBRL(best.suggested)}` : ""}
                      </Badge>
                    )}
                    <form action={deleteSimulation.bind(null, s.id)}>
                      <ConfirmSubmit message="Excluir esta simulação?" size="icon" className="h-8 w-8">
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="sr-only">Excluir</span>
                      </ConfirmSubmit>
                    </form>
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
