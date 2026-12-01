import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/coming-soon";

export default async function DocsPage({ params }: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (empresa === "fecha-mais-solar") notFound();
  return (
    <ComingSoon
      title="Documentos dos clientes"
      stage="Etapa 2"
      items={["Contratos e briefings por cliente", "Acessos e planilhas", "Links do Google Drive organizados", "Busca por cliente e categoria"]}
    />
  );
}
