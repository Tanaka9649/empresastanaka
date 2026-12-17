import { notFound } from "next/navigation";
import { PainelClinica } from "@/components/atendimento/painel-clinica";
import { BRANDS, isBrandSlug } from "@/lib/brands";

export const dynamic = "force-dynamic";
export const metadata = { title: "Atendimento" };

export default async function ClinicaPage({ params }: { params: Promise<{ empresa: string; clinica: string }> }) {
  const { empresa, clinica } = await params;
  if (!isBrandSlug(empresa) || !BRANDS[empresa].hasAtendimento) notFound();
  return <PainelClinica empresa={empresa} slug={clinica} />;
}
