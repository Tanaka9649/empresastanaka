import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { isBrandSlug, logoHeight } from "@/lib/brands";
import { notFound } from "next/navigation";

export default async function ClientFocusLayout({ children, params }: { children: React.ReactNode; params: Promise<{ empresa: string }> }) {
  const { empresa } = await params;
  if (!isBrandSlug(empresa)) notFound();
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <span className="absolute inset-x-0 top-0 h-1 bg-brand" aria-hidden />
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
          <Link
            href={`/${empresa}/clientes`}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Link>
          <BrandLogo slug={empresa} height={logoHeight(empresa, 26)} />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">{children}</main>
    </>
  );
}
