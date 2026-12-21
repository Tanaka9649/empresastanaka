import React, { useEffect, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender } from "remotion";
import { desenharCapa, LAYOUT_PADRAO, type CapaLayout } from "./capa-desenho";

/** Capa no modelo salvo no Farol: usa o MESMO desenho do editor de capa, para sair idêntica. */
export type CapaProps = { layout: Partial<CapaLayout>; fundo: string | null; logo: string | null };

const FONTES = "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;900&family=Inter:wght@400;600;700;900&family=Poppins:wght@400;600;700;900&family=Anton&family=Bebas+Neue&family=Oswald:wght@400;600;700&family=Archivo+Black&family=Lora:wght@400;600;700&family=Playfair+Display:wght@400;700;900&display=swap";
const imagem = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = () => ok(null);
  i.src = src;
});

export const CapaModelo: React.FC<CapaProps> = (p) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [espera] = useState(() => delayRender("desenhando a capa"));
  useEffect(() => {
    (async () => {
      const L: CapaLayout = { ...LAYOUT_PADRAO, ...p.layout };
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = FONTES;
      const carregou = new Promise<void>((r) => { link.onload = () => r(); link.onerror = () => r(); setTimeout(r, 8000); });
      document.head.appendChild(link);
      await carregou;
      try { await document.fonts.load(`${L.peso} ${L.tamanho}px "${L.fonte}"`); } catch { /* segue com a fonte reserva */ }
      if (L.layout === "duplo") { try { await document.fonts.load(`${L.peso2 ?? 400} ${L.tamanho}px "${L.fonte2 ?? "Lora"}"`); } catch { /* reserva */ } }
      const [fundo, logo] = await Promise.all([p.fundo ? imagem(p.fundo) : null, p.logo && L.logo ? imagem(p.logo) : null]);
      const ctx = ref.current?.getContext("2d");
      if (ctx) desenharCapa(ctx, L, fundo, logo);
    })().finally(() => continueRender(espera));
  }, [espera, p.fundo, p.logo, p.layout]);
  return (
    <AbsoluteFill style={{ background: "#111" }}>
      <canvas ref={ref} width={1080} height={1920} style={{ width: 1080, height: 1920 }} />
    </AbsoluteFill>
  );
};
