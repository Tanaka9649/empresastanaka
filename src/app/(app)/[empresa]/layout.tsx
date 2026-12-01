import { BrandLogo } from "@/components/brand-logo";
import { BRANDS, isBrandSlug } from "@/lib/brands";
import { notFound } from "next/navigation";

export default async function CompanyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (!isBrandSlug(empresa)) notFound();
  const b = BRANDS[empresa];
  return (
    <div data-brand={empresa}>
      <div className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-5 py-4 shadow-sm">
        <div className="flex items-center gap-4">
          <BrandLogo slug={empresa} height={b.logoAspect > 3 ? 26 : 44} />
          <span className="hidden h-8 w-px bg-border sm:block" aria-hidden />
          <p className="hidden text-sm text-muted-foreground sm:block">{b.tagline}</p>
        </div>
        <span className="h-3 w-3 rounded-full bg-brand" aria-hidden />
      </div>
      {children}
    </div>
  );
}
