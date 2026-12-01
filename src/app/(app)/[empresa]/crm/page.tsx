import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/coming-soon";
import { BRANDS, isBrandSlug } from "@/lib/brands";

export default async function CrmPage({ params }: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (!isBrandSlug(empresa) || !BRANDS[empresa].hasCrm) notFound(); // Fecha Mais Solar não tem CRM
  return (
    <ComingSoon
      title="CRM"
      stage="Etapa 2"
      items={[
        "Pipeline Kanban personalizável com arrastar e soltar",
        "Entrada automática de leads via webhook do n8n",
        "Valor estimado, histórico de interações e motivos de perda",
        "Conversão do lead em cliente com um clique",
      ]}
    />
  );
}
