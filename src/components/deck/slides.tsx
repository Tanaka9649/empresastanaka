import { Check, Sparkles } from "lucide-react";
import { BRANDS, type BrandSlug } from "@/lib/brands";
import type { DeckContent } from "@/lib/deck";
import { cn } from "@/lib/utils";

export const SLIDE_W = 1280;
export const SLIDE_H = 720;
export const SLIDE_TITLES = ["Capa", "Quem somos & método", "Números & cases", "Escopo & entregáveis", "Proposta & próximos passos"];

type Props = {
  slug: BrandSlug;
  content: DeckContent;
  live: { ativos: number; finalizados: number };
  prospect: string;
  dateLabel: string;
};

export function Logo({ slug, white, height }: { slug: BrandSlug; white?: boolean; height: number }) {
  const b = BRANDS[slug];
  const w = Math.round(height * b.logoAspect);
  if (white) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={b.logoWhite} alt={b.name} width={w} height={height} style={{ height, width: w }} />;
  }
  return (
    <span className="inline-flex" style={{ height, width: w }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.logo} alt={b.name} width={w} height={height} className="h-full w-full object-contain dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.logoWhite} alt="" aria-hidden width={w} height={height} className="hidden h-full w-full object-contain dark:block" />
    </span>
  );
}

function Frame({ slug, n, title, children }: { slug: BrandSlug; n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="deck-slide relative flex flex-col overflow-hidden bg-card text-foreground" style={{ width: SLIDE_W, height: SLIDE_H }}>
      <span className="absolute inset-x-0 top-0 h-2 bg-brand" />
      <header className="flex items-center justify-between px-16 pb-4 pt-12">
        <h2 className="text-[40px] font-semibold leading-tight tracking-tight">{title}</h2>
        <Logo slug={slug} height={Math.round(30 * Math.sqrt(5.5 / BRANDS[slug].logoAspect))} />
      </header>
      <div className="flex-1 px-16 pb-10">{children}</div>
      <footer className="flex items-center justify-between border-t border-border px-16 py-4 text-[14px] text-muted-foreground">
        <span>{BRANDS[slug].name}</span>
        <span className="num">{n} / 5</span>
      </footer>
    </div>
  );
}

export function CoverSlide({ slug, content, prospect, dateLabel }: Props) {
  const b = BRANDS[slug];
  return (
    <div className="deck-slide relative flex flex-col justify-between overflow-hidden text-white" style={{ width: SLIDE_W, height: SLIDE_H, background: b.color }}>
      <div className="absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full opacity-10" style={{ background: "#fff" }} />
      <div className="absolute -bottom-56 right-40 h-[420px] w-[420px] rounded-full opacity-[0.06]" style={{ background: "#fff" }} />
      <div className="relative px-20 pt-20">
        <Logo slug={slug} white height={Math.round(64 * Math.sqrt(5.5 / b.logoAspect))} />
      </div>
      <div className="relative px-20">
        <p className="max-w-[980px] text-[64px] font-semibold leading-[1.08] tracking-tight">{content.positioning}</p>
        {content.coverSubtitle && <p className="mt-6 max-w-[900px] text-[26px] text-white/80">{content.coverSubtitle}</p>}
      </div>
      <div className="relative flex items-end justify-between px-20 pb-16 text-[20px]">
        <div>
          {prospect ? (
            <>
              <p className="text-white/70">Preparado para</p>
              <p className="text-[30px] font-semibold">{prospect}</p>
            </>
          ) : (
            <p className="text-white/70">Apresentação institucional</p>
          )}
        </div>
        <p className="text-white/70">{dateLabel}</p>
      </div>
    </div>
  );
}

export function AboutSlide({ slug, content }: Props) {
  const m = content.about.method;
  return (
    <Frame slug={slug} n={2} title={content.about.title}>
      <div className="grid h-full grid-cols-[1fr_1.25fr] gap-14">
        <p className="text-[24px] leading-relaxed text-muted-foreground">{content.about.text}</p>
        <div>
          <p className="mb-5 text-[15px] font-semibold uppercase tracking-[0.18em] text-brand">Método de trabalho</p>
          <ol className="space-y-3">
            {m.map((s, i) => (
              <li key={i} className="flex items-start gap-4 rounded-xl border border-border bg-background/60 px-5 py-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-[17px] font-semibold text-brand-foreground">{i + 1}</span>
                <div>
                  <p className="text-[19px] font-semibold">{s.title}</p>
                  {s.text && <p className="text-[16px] leading-snug text-muted-foreground">{s.text}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Frame>
  );
}

export function NumbersSlide({ slug, content, live }: Props) {
  const tiles = [
    ...(content.numbers.showLive
      ? [
          { value: String(live.ativos), label: live.ativos === 1 ? "cliente ativo hoje" : "clientes ativos hoje", n: live.ativos },
          { value: String(live.finalizados), label: live.finalizados === 1 ? "serviço finalizado" : "serviços finalizados", n: live.finalizados },
        ].filter((t) => t.n > 0) // número zerado não aparece para o prospect
      : []),
    ...content.numbers.highlights,
  ].slice(0, 5);
  const cases = content.numbers.cases;
  return (
    <Frame slug={slug} n={3} title={content.numbers.title}>
      <div className="flex h-full flex-col gap-8">
        {tiles.length > 0 && (
          <div className="grid gap-5" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
            {tiles.map((t, i) => (
              <div key={i} className="rounded-2xl bg-brand-soft px-6 py-6">
                <p className="num text-[46px] font-bold leading-none tracking-tight text-brand">{t.value}</p>
                <p className="mt-3 text-[17px] leading-snug text-muted-foreground">{t.label}</p>
              </div>
            ))}
          </div>
        )}
        {cases.length > 0 && (
          <div className="grid flex-1 gap-5" style={{ gridTemplateColumns: `repeat(${cases.length}, minmax(0, 1fr))` }}>
            {cases.map((c, i) => (
              <div key={i} className="flex flex-col rounded-2xl border border-border p-6">
                <p className="text-[14px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">Case</p>
                <p className="mt-2 text-[22px] font-semibold">{c.title}</p>
                {c.result && <p className="mt-3 text-[30px] font-bold leading-tight text-brand">{c.result}</p>}
                {c.description && <p className="mt-3 text-[16px] leading-snug text-muted-foreground">{c.description}</p>}
              </div>
            ))}
          </div>
        )}
        {tiles.length === 0 && cases.length === 0 && (
          <p className="text-[20px] text-muted-foreground">Adicione destaques e cases no editor da apresentação.</p>
        )}
      </div>
    </Frame>
  );
}

function ListCol({ title, items, icon }: { title: string; items: string[]; icon: "check" | "spark" }) {
  return (
    <div className="rounded-2xl border border-border p-6">
      <p className="mb-4 text-[15px] font-semibold uppercase tracking-[0.15em] text-brand">{title}</p>
      <ul className="space-y-3">
        {items.map((it, i) => (
          <li key={i} className="flex items-start gap-3 text-[18px] leading-snug">
            {icon === "check" ? <Check className="mt-1 h-5 w-5 shrink-0 text-brand" /> : <Sparkles className="mt-1 h-5 w-5 shrink-0 text-brand" />}
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ScopeSlide({ slug, content }: Props) {
  return (
    <Frame slug={slug} n={4} title={content.scope.title}>
      <div className="grid h-full grid-cols-3 gap-5">
        <ListCol title="O que fazemos" items={content.scope.items} icon="check" />
        <ListCol title="Diferenciais" items={content.scope.differentials} icon="spark" />
        <ListCol title="Entregáveis" items={content.scope.deliverables} icon="check" />
      </div>
    </Frame>
  );
}

export function ProposalSlide({ slug, content, prospect }: Props) {
  const p = content.proposal;
  const c = content.contact;
  return (
    <Frame slug={slug} n={5} title={p.title}>
      <div className="grid h-full grid-cols-[1.6fr_1fr] gap-8">
        <div className={cn("grid content-start items-start gap-4", p.plans.length > 1 && "grid-cols-2", p.plans.length > 2 && "grid-cols-3")}>
          {p.plans.map((pl, i) => (
            <div key={i} className={cn("flex flex-col rounded-2xl border-2 p-6", i === 0 ? "border-brand" : "border-border")}>
              <p className="text-[20px] font-semibold">{pl.name}</p>
              <p className="mt-3">
                <span className="num text-[40px] font-bold tracking-tight text-brand">{pl.price}</span>
                <span className="text-[18px] text-muted-foreground">{pl.period}</span>
              </p>
              <ul className="mt-4 space-y-2">
                {pl.items.map((it, j) => (
                  <li key={j} className="flex items-start gap-2 text-[16px] leading-snug">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> {it}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-5">
          <div className="rounded-2xl bg-brand-soft p-6">
            <p className="mb-3 text-[15px] font-semibold uppercase tracking-[0.15em] text-brand">Próximos passos</p>
            <ol className="space-y-2">
              {p.nextSteps.map((s, i) => (
                <li key={i} className="flex items-start gap-3 text-[17px] leading-snug">
                  <span className="num font-bold text-brand">{i + 1}.</span> {s}
                </li>
              ))}
            </ol>
          </div>
          {p.conditions && <p className="whitespace-pre-line text-[15px] leading-snug text-muted-foreground">{p.conditions}</p>}
          <div className="mt-auto space-y-1 text-[15px] text-muted-foreground">
            {p.validity && <p>Proposta válida por {p.validity}{prospect ? ` · ${prospect}` : ""}</p>}
            {(c.name || c.phone || c.email || c.site) && (
              <p className="text-foreground">{[c.name, c.phone, c.email, c.site].filter(Boolean).join(" · ")}</p>
            )}
          </div>
        </div>
      </div>
    </Frame>
  );
}

export const SLIDES = [CoverSlide, AboutSlide, NumbersSlide, ScopeSlide, ProposalSlide];
