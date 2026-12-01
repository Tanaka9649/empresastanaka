"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Expand, FileDown, PencilLine, RotateCcw, Save, X } from "lucide-react";
import { saveMeetingProposal } from "@/app/actions/deck";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { BRANDS, type BrandSlug } from "@/lib/brands";
import { linesToList, type DeckContent } from "@/lib/deck";
import { cn } from "@/lib/utils";
import { SLIDES, SLIDE_H, SLIDE_TITLES, SLIDE_W } from "./slides";

type Props = {
  slug: BrandSlug;
  base: DeckContent;
  live: { ativos: number; finalizados: number };
  initialProspect: string;
  dateLabel: string;
};

export function DeckPresenter({ slug, base, live, initialProspect, dateLabel }: Props) {
  const [index, setIndex] = useState(0);
  const [prospect, setProspect] = useState(initialProspect);
  const [proposal, setProposal] = useState(base.proposal);
  const [editing, setEditing] = useState(false);
  const [scale, setScale] = useState(0.5);
  const [saved, setSaved] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [pending, start] = useTransition();
  const stage = useRef<HTMLDivElement>(null);
  const content: DeckContent = { ...base, proposal };
  const props = { slug, content, live, prospect, dateLabel };

  const go = useCallback((d: number) => setIndex((i) => Math.max(0, Math.min(SLIDES.length - 1, i + d))), []);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => setScale(Math.min(el.clientWidth / SLIDE_W, el.clientHeight / SLIDE_H));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [editing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        go(1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(-1);
      } else if (e.key === "Home") setIndex(0);
      else if (e.key === "End") setIndex(SLIDES.length - 1);
      else if (e.key.toLowerCase() === "f") toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  useEffect(() => {
    const name = BRANDS[slug].name;
    document.title = prospect ? `Apresentação ${name} — ${prospect}` : `Apresentação ${name}`;
  }, [prospect, slug]);

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  const setPlan = (i: number, patch: Partial<DeckContent["proposal"]["plans"][number]>) =>
    setProposal((p) => ({ ...p, plans: p.plans.map((pl, j) => (j === i ? { ...pl, ...patch } : pl)) }));

  const Current = SLIDES[index];

  return (
    <>
      {/* Tela */}
      <div className="deck-screen flex h-screen flex-col bg-muted/40">
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-4 py-2">
          <Link href={`/${slug}/apresentacao`} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Editor
          </Link>
          <div className="mx-2 h-6 w-px bg-border" />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Preparado para
            <Input value={prospect} onChange={(e) => setProspect(e.target.value)} placeholder="Nome do prospect (opcional)" className="h-8 w-56" />
          </label>
          <div className="ml-auto flex items-center gap-2">
            <Button variant={editing ? "primary" : "outline"} size="sm" onClick={() => setEditing((v) => !v)}>
              <PencilLine className="h-4 w-4" /> Ajustar proposta
            </Button>
            <Button variant="outline" size="sm" onClick={toggleFullscreen}>
              <Expand className="h-4 w-4" /> Tela cheia
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <FileDown className="h-4 w-4" /> Exportar PDF
            </Button>
            <ThemeToggle className="h-8 w-8" />
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <div ref={stage} className="relative min-h-0 flex-1 p-6">
              <div
                className="absolute left-1/2 top-1/2 overflow-hidden rounded-xl shadow-2xl ring-1 ring-border"
                style={{ width: SLIDE_W, height: SLIDE_H, transform: `translate(-50%, -50%) scale(${Math.max(0.1, scale * 0.98)})` }}
              >
                <Current {...props} />
              </div>
            </div>
            <div className="flex items-center justify-center gap-3 pb-4">
              <Button variant="outline" size="icon" onClick={() => go(-1)} disabled={index === 0} aria-label="Slide anterior">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="flex items-center gap-1.5">
                {SLIDES.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setIndex(i)}
                    title={SLIDE_TITLES[i]}
                    aria-label={`Ir para ${SLIDE_TITLES[i]}`}
                    className={cn("h-2 rounded-full transition-all", i === index ? "w-8 bg-brand" : "w-2 bg-border hover:bg-muted-foreground")}
                  />
                ))}
              </div>
              <Button variant="outline" size="icon" onClick={() => go(1)} disabled={index === SLIDES.length - 1} aria-label="Próximo slide">
                <ChevronRight className="h-4 w-4" />
              </Button>
              <span className="ml-2 text-xs text-muted-foreground">
                {SLIDE_TITLES[index]} · ← → para navegar · F tela cheia
              </span>
            </div>
          </div>

          {editing && (
            <aside className="w-[360px] shrink-0 overflow-y-auto border-l border-border bg-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Proposta desta reunião</h2>
                <button onClick={() => setEditing(false)} aria-label="Fechar" className="rounded p-1 hover:bg-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mb-4 text-xs text-muted-foreground">As mudanças aparecem na hora no slide 5 e no PDF. Só viram padrão se você salvar.</p>
              <div className="space-y-5">
                {proposal.plans.map((pl, i) => (
                  <div key={i} className="space-y-2 rounded-md border border-border p-3">
                    <Field label={`Plano ${i + 1}`}>
                      <Input value={pl.name} onChange={(e) => setPlan(i, { name: e.target.value })} />
                    </Field>
                    <div className="grid grid-cols-[1fr_90px] gap-2">
                      <Field label="Valor">
                        <Input value={pl.price} onChange={(e) => setPlan(i, { price: e.target.value })} />
                      </Field>
                      <Field label="Período">
                        <Input value={pl.period} onChange={(e) => setPlan(i, { period: e.target.value })} />
                      </Field>
                    </div>
                    <Field label="Itens (um por linha)">
                      <Textarea key={`items-${i}-${resetKey}`} rows={4} defaultValue={pl.items.join("\n")} onChange={(e) => setPlan(i, { items: linesToList(e.target.value) })} />
                    </Field>
                    {proposal.plans.length > 1 && (
                      <button className="text-xs text-bad hover:underline" onClick={() => {
                          setProposal((p) => ({ ...p, plans: p.plans.filter((_, j) => j !== i) }));
                          setResetKey((k) => k + 1);
                        }}>
                        Remover plano
                      </button>
                    )}
                  </div>
                ))}
                {proposal.plans.length < 3 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setProposal((p) => ({ ...p, plans: [...p.plans, { name: "Novo plano", price: "R$ —", period: "/mês", items: [] }] }))}
                  >
                    + Adicionar plano
                  </Button>
                )}
                <Field label="Condições (pagamento, prazo de contrato…)">
                  <Textarea rows={3} value={proposal.conditions} onChange={(e) => setProposal((p) => ({ ...p, conditions: e.target.value }))} />
                </Field>
                <Field label="Próximos passos (um por linha)">
                  <Textarea key={`steps-${resetKey}`} rows={3} defaultValue={proposal.nextSteps.join("\n")} onChange={(e) => setProposal((p) => ({ ...p, nextSteps: linesToList(e.target.value) }))} />
                </Field>
                <Field label="Validade da proposta">
                  <Input value={proposal.validity} onChange={(e) => setProposal((p) => ({ ...p, validity: e.target.value }))} />
                </Field>
                <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                  <Button
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        await saveMeetingProposal(slug, proposal, prospect);
                        setSaved("Proposta salva como padrão.");
                        setTimeout(() => setSaved(null), 3000);
                      })
                    }
                  >
                    <Save className="h-4 w-4" /> {pending ? "Salvando…" : "Salvar como padrão"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setProposal(base.proposal);
                      setResetKey((k) => k + 1);
                    }}
                  >
                    <RotateCcw className="h-4 w-4" /> Restaurar
                  </Button>
                </div>
                {saved && <p className="text-xs text-ok">{saved}</p>}
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Impressão / PDF: um slide por página, 16:9 */}
      <div className="deck-print" aria-hidden>
        {SLIDES.map((S, i) => (
          <div key={i} className="deck-page">
            <S {...props} />
          </div>
        ))}
      </div>
    </>
  );
}
