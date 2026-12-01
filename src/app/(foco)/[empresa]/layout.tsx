import { notFound } from "next/navigation";
import { isBrandSlug } from "@/lib/brands";

/** Telas em foco (cliente aberto, apresentação): sem menu lateral, sem lista de empresas */
export default async function FocusCompanyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (!isBrandSlug(empresa)) notFound();
  return (
    <div data-brand={empresa} className="min-h-screen bg-background">
      {children}
    </div>
  );
}
