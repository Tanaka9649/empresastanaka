import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { RotateCcw } from "lucide-react";
import { restoreDefaultFees } from "@/app/actions/marketplace";
import { ConfirmSubmit } from "@/components/action-forms";
import { CalculatorSection } from "@/components/calculator/section";
import { FeeEditor } from "@/components/calculator/fee-editor";
import { PageHeader } from "@/components/kpi";
import { getDb, schema } from "@/lib/db";
import { getCompanyOr404 } from "@/lib/data/companies";
import { getFees } from "@/lib/data/marketplace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calculadora de marketplaces" };

export default async function CalculatorPage({ params }: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (empresa !== "rasant") notFound();
  const { company, brand } = await getCompanyOr404(empresa);
  const [clients, fees] = await Promise.all([
    getDb()
      .select({ id: schema.clients.id, name: schema.clients.name })
      .from(schema.clients)
      .where(eq(schema.clients.companyId, company.id))
      .orderBy(asc(schema.clients.name)),
    getFees(),
  ]);
  return (
    <>
      <PageHeader title="Calculadora de marketplaces" description="Compare comissão, tarifas e lucro nos 5 canais e salve a simulação no cliente" />
      <CalculatorSection companyId={company.id} clientId={null} slug={brand.slug} clients={clients} />
      <details className="group mt-6 rounded-lg border border-border bg-card shadow-sm">
        <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold">Taxas dos marketplaces (editáveis)</summary>
        <div className="space-y-4 border-t border-border p-5">
          <p className="text-xs text-muted-foreground">
            Valores de referência pesquisados em 02/12/2026 em fontes públicas. A comissão varia por categoria e tipo de conta: abra o painel de cada canal com o
            primeiro cliente, compare, ajuste aqui e marque como conferida. Comece pelo Mercado Livre (% da categoria exata) e pelo Magalu (% e tarifa do contrato).
          </p>
          <FeeEditor fees={fees} />
          <form action={restoreDefaultFees}>
            <ConfirmSubmit message="Voltar todas as taxas para os valores de referência?" variant="ghost" size="sm">
              <RotateCcw className="h-3.5 w-3.5" /> Restaurar valores de referência
            </ConfirmSubmit>
          </form>
        </div>
      </details>
    </>
  );
}
