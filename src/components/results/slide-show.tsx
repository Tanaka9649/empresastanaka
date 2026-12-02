"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Expand, FileDown, PencilLine } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const W = 1280;
const H = 720;

/** Apresentador genérico: recebe os slides já montados no servidor (tela cheia, teclado e PDF 16:9) */
export function SlideShow({
  slides,
  backHref,
  editHref,
  docTitle,
}: {
  slides: { id: string; title: string; node: React.ReactNode }[];
  backHref: string;
  editHref?: string;
  docTitle: string;
}) {
  const [index, setIndex] = useState(0);
  const [scale, setScale] = useState(0.5);
  const stage = useRef<HTMLDivElement>(null);
  const go = useCallback((d: number) => setIndex((i) => Math.max(0, Math.min(slides.length - 1, i + d))), [slides.length]);

  useEffect(() => {
    document.title = docTitle;
  }, [docTitle]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => setScale(Math.min(el.clientWidth / W, el.clientHeight / H));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        go(1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(-1);
      } else if (e.key === "Home") setIndex(0);
      else if (e.key === "End") setIndex(slides.length - 1);
      else if (e.key.toLowerCase() === "f") toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, slides.length]);

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  const current = slides[index];

  return (
    <>
      <div className="deck-screen flex h-screen flex-col bg-muted/40">
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-4 py-2">
          <Link href={backHref} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Link>
          <div className="ml-auto flex items-center gap-2">
            {editHref && (
              <Link href={editHref} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm hover:bg-muted">
                <PencilLine className="h-4 w-4" /> Editar textos
              </Link>
            )}
            <Button variant="outline" size="sm" onClick={toggleFullscreen}>
              <Expand className="h-4 w-4" /> Tela cheia
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <FileDown className="h-4 w-4" /> Exportar PDF
            </Button>
            <ThemeToggle className="h-8 w-8" />
          </div>
        </div>

        <div ref={stage} className="relative min-h-0 flex-1 p-6">
          <div
            className="absolute left-1/2 top-1/2 overflow-hidden rounded-xl shadow-2xl ring-1 ring-border"
            style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${Math.max(0.1, scale * 0.98)})` }}
          >
            {current?.node}
          </div>
        </div>
        <div className="flex items-center justify-center gap-3 pb-4">
          <Button variant="outline" size="icon" onClick={() => go(-1)} disabled={index === 0} aria-label="Slide anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-1.5">
            {slides.map((s, i) => (
              <button
                key={s.id}
                onClick={() => setIndex(i)}
                title={s.title}
                aria-label={`Ir para ${s.title}`}
                className={cn("h-2 rounded-full transition-all", i === index ? "w-8 bg-brand" : "w-2 bg-border hover:bg-muted-foreground")}
              />
            ))}
          </div>
          <Button variant="outline" size="icon" onClick={() => go(1)} disabled={index === slides.length - 1} aria-label="Próximo slide">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="ml-2 text-xs text-muted-foreground">
            {current?.title} · ← → para navegar · F tela cheia
          </span>
        </div>
      </div>

      <div className="deck-print" aria-hidden>
        {slides.map((s) => (
          <div key={s.id} className="deck-page">
            {s.node}
          </div>
        ))}
      </div>
    </>
  );
}
