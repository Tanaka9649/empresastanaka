import { notFound } from "next/navigation";
import { PageHeader } from "@/components/kpi";
import { ListaClinicas } from "@/components/atendimento/lista-clinicas";
import { BRANDS, isBrandSlug } from "@/lib/brands";

export const dynamic = "force-dynamic";
export const metadata = { title: "Atendimento" };

export default async function AtendimentoPage({ params }: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (!isBrandSlug(empresa) || !BRANDS[empresa].hasAtendimento) notFound();
  return (
    <div className="space-y-6">
      <PageHeader title="Atendimento" description="Atendente de IA no WhatsApp das clínicas: primeiro contato, perguntas, agendamento pelo grupo e fotos." />
      <ListaClinicas empresa={empresa} />
    </div>
  );
}
