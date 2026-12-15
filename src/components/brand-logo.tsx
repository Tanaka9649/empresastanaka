import { BRANDS, type BrandSlug } from "@/lib/brands";
import { cn } from "@/lib/utils";

/** Logo da empresa: versão colorida no modo claro e branca no modo escuro (troca instantânea via CSS) */
export function BrandLogo({ slug, height = 32, className }: { slug: BrandSlug; height?: number; className?: string }) {
  const b = BRANDS[slug];
  const width = Math.round(height * b.logoAspect);
  return (
    <span className={cn("inline-flex shrink-0", className)} style={{ height, width }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.logo} alt={b.name} width={width} height={height} className="h-full w-full object-contain dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.logoWhite} alt="" aria-hidden width={width} height={height} className="hidden h-full w-full object-contain dark:block" />
    </span>
  );
}

export function TmcMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-background">
        <svg viewBox="0 0 64 64" className="h-5 w-5" aria-hidden>
          <path d="M32 7l9 7H23z M25 16h14v7H25z M26 25h12l4 31H22z" fill="currentColor" />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold tracking-tight">Farol PIER7</span>
        <span className="block text-[11px] text-muted-foreground">Marketing</span>
      </span>
    </span>
  );
}
