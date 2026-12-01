import { BrandLogo } from "@/components/brand-logo";
import { BRANDS, isBrandSlug, logoHeight } from "@/lib/brands";
import { notFound } from "next/navigation";
import { EyeOff } from "lucide-react";
import { setCompanyHidden } from "@/app/actions/companies";
import { SubmitButton } from "@/components/action-forms";
import { getHiddenSlugs } from "@/lib/data/companies";

export default async function CompanyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (!isBrandSlug(empresa)) notFound();
  const b = BRANDS[empresa];
  const isHidden = (await getHiddenSlugs()).includes(empresa);
  return (
    <div data-brand={empresa}>
      <div className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-5 py-4 shadow-sm">
        <div className="flex items-center gap-4">
          <BrandLogo slug={empresa} height={logoHeight(empresa, 30)} />
          <span className="hidden h-8 w-px bg-border sm:block" aria-hidden />
          <p className="hidden text-sm text-muted-foreground sm:block">{b.tagline}</p>
        </div>
        <span className="h-3 w-3 rounded-full bg-brand" aria-hidden />
      </div>
      {isHidden && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2">
            <EyeOff className="h-4 w-4 text-warn" /> {b.name} está oculta do Hub e dos resultados gerais.
          </span>
          <form action={setCompanyHidden.bind(null, empresa, false)}>
            <SubmitButton variant="outline" size="sm">
              Mostrar de novo
            </SubmitButton>
          </form>
        </div>
      )}
      {children}
    </div>
  );
}
