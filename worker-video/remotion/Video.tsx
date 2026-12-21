import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import "@fontsource/montserrat/latin-700.css";
import "@fontsource/montserrat/latin-900.css";
import "@fontsource/montserrat/latin-400.css";
import "@fontsource/montserrat/latin-600.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-900.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/poppins/latin-900.css";
import "@fontsource/anton/latin-400.css";
import "@fontsource/bebas-neue/latin-400.css";

const fontFamily = "Montserrat, Arial, sans-serif";
const familia = (e: Estilo) => `${e.fonte || "Montserrat"}, Montserrat, Arial, sans-serif`;
const hexA = (hex: string, a: number) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export type Palavra = { t: string; ini: number; fim: number };
export type Estilo = {
  cor: string; corTexto: string; fundo: string; logoUrl: string | null;
  legendaPos: "baixo" | "meio"; cta: string; barraProgresso: boolean; zoom: boolean; reactLayout: "empilhado" | "pip";
  // configuráveis pelo bloco "Estilo de vídeo" (opcionais: sem eles, vale o visual padrão)
  fonte?: string; peso?: number; contorno?: number; corContorno?: string; fundoTexto?: string; opacidadeFundo?: number;
  tamanho?: number; posX?: number; posY?: number; animacao?: "palavra" | "pop" | "nenhuma"; maiusculas?: boolean; italico?: boolean;
  legendas?: boolean; headline?: boolean;
  palavrasPorVez?: number; destaqueTipo?: "cor" | "caixa" | "maior" | "sublinhado" | "nenhum"; opacidadeOutras?: number; sombra?: boolean;
  ctaAtivo?: boolean; ctaDuracao?: number; ctaCorTexto?: string; ctaCorFundo?: string; ctaFonte?: string; ctaTamanho?: number; ctaPos?: "topo" | "meio" | "baixo";
  tituloFonte?: string; tituloPeso?: number; tituloTamanho?: number; tituloCorTexto?: string; tituloCorFundo?: string; tituloFundo?: boolean;
  tituloContorno?: number; tituloMaiusculas?: boolean; tituloPosY?: number; tituloDuracao?: number;
  // do bloco de edição
  enquadramento?: "preencher" | "caber"; videoPosX?: number; videoPosY?: number; volumeViral?: number;
};
export type Props = {
  modo: "principal" | "react";
  fonte: string;              // vídeo da pessoa (ou corte)
  inicio: number;             // segundo de início dentro da fonte
  duracao: number;            // segundos do vídeo final
  viral?: string | null;      // react: vídeo viral
  viralDur?: number;
  soFalaDe?: number | null;   // react: a partir daqui a pessoa ocupa a tela toda
  palavras: Palavra[];        // tempos relativos ao vídeo final
  destaques: { inicio: number; fim: number }[];
  broll: { inicio: number; fim: number; url?: string | null; texto?: string | null }[];
  estilo: Estilo;
  tituloCapa: string;
  capa?: boolean;
  // edição elaborada (plano do Claude)
  enquadres?: { inicio: number; zoom: number }[];
  frases?: { inicio: number; fim: number; linhas: { t: string; grande?: boolean }[] }[];
  imagens?: { inicio: number; fim: number; url: string; modo: "card" | "tela" | "metade" | "logo" }[];
};

const FPS = 30;
const s = (seg: number) => Math.max(0, Math.round(seg * FPS));

function blocos(palavras: Palavra[], maxPalavras = 3) {
  const n = Math.max(1, Math.min(6, Math.round(maxPalavras)));
  const maxChars = n <= 3 ? 18 : n * 7;
  const out: Palavra[][] = [];
  let atual: Palavra[] = [];
  for (const p of palavras) {
    const prev = atual[atual.length - 1];
    const pausa = prev && p.ini - prev.fim > 0.6;
    const chars = atual.reduce((n, x) => n + x.t.length, 0);
    if (atual.length && (atual.length >= n || pausa || chars + p.t.length > maxChars || /[.!?]$/.test(prev?.t ?? ""))) {
      out.push(atual);
      atual = [];
    }
    atual.push(p);
  }
  if (atual.length) out.push(atual);
  return out;
}

const Legenda: React.FC<{ palavras: Palavra[]; estilo: Estilo; topo: string }> = ({ palavras, estilo, topo }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const bs = React.useMemo(() => blocos(palavras, estilo.palavrasPorVez ?? 3), [palavras, estilo.palavrasPorVez]);
  const bloco = bs.find((b) => t >= b[0].ini - 0.05 && t <= b[b.length - 1].fim + 0.25);
  if (!bloco || estilo.legendas === false) return null;
  const anim = estilo.animacao ?? "palavra";
  const entrada = anim === "nenhuma" ? 1 : spring({ frame: frame - s(bloco[0].ini), fps: FPS, config: { damping: anim === "pop" ? 9 : 14, mass: 0.6 } });
  const escalaIni = anim === "pop" ? 0.6 : 0.85;
  const tam = Math.round(82 * ((estilo.tamanho ?? 60) / 60));
  const contorno = estilo.contorno ?? 3;
  const opFundo = (estilo.opacidadeFundo ?? 0) / 100;
  const centroX = estilo.posX ?? 50;
  return (
    <div style={{ position: "absolute", left: `${centroX - 44}%`, width: "88%", top: topo, display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 18,
      transform: `scale(${escalaIni + (1 - escalaIni) * entrada})`,
      background: opFundo > 0 ? hexA(estilo.fundoTexto ?? "#000000", opFundo) : undefined, padding: opFundo > 0 ? "14px 24px" : 0, borderRadius: 18 }}>
      {bloco.map((p, i) => {
        const tipo = estilo.destaqueTipo ?? "cor";
        const ativa = tipo !== "nenhum" && anim !== "nenhuma" && t >= p.ini && t <= p.fim + 0.05;
        const opOutras = tipo === "nenhum" ? 1 : (estilo.opacidadeOutras ?? 100) / 100;
        const base: React.CSSProperties = {
          fontFamily: familia(estilo), fontWeight: estilo.peso ?? 900, fontStyle: estilo.italico ? "italic" : "normal",
          fontSize: tam, lineHeight: 1.05, textTransform: estilo.maiusculas === false ? "none" : "uppercase",
          color: estilo.corTexto, opacity: ativa ? 1 : opOutras, display: "inline-block",
          WebkitTextStroke: contorno ? `${contorno}px ${estilo.corContorno ?? "rgba(0,0,0,0.85)"}` : undefined, paintOrder: "stroke",
          textShadow: estilo.sombra === false ? undefined : "0 6px 18px rgba(0,0,0,0.65)",
        };
        if (ativa && tipo === "cor") base.color = estilo.cor;
        if (ativa && tipo === "caixa") Object.assign(base, { background: estilo.cor, padding: "0 14px", borderRadius: 12, WebkitTextStroke: undefined, textShadow: undefined });
        if (ativa && tipo === "maior") Object.assign(base, { color: estilo.cor, transform: "scale(1.18)" });
        if (ativa && tipo === "sublinhado") Object.assign(base, { fontStyle: "italic", textDecoration: "underline", textDecorationColor: estilo.cor, textDecorationThickness: Math.max(6, Math.round(tam * 0.09)), textUnderlineOffset: Math.round(tam * 0.18) });
        return <span key={i} style={base}>{p.t.replace(/[.,;:]$/, "")}</span>;
      })}
    </div>
  );
};

const Fonte: React.FC<{ src: string; inicio: number; duracao: number; destaques: Props["destaques"]; zoom: boolean; volume?: number; estilo?: Estilo; enquadres?: Props["enquadres"] }> = ({ src, inicio, destaques, zoom, volume = 1, estilo, enquadres }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  let escala = 1;
  const seco = !!enquadres?.length;
  if (seco) {
    // troca seca de enquadramento (como câmera 2): vale o último enquadre que já começou
    for (const e of enquadres!) if (t >= e.inicio) escala = e.zoom;
  } else if (zoom) {
    for (const d of destaques) {
      if (t >= d.inicio - 0.3 && t <= d.fim + 0.3) {
        escala = interpolate(t, [d.inicio - 0.3, d.inicio, d.fim, d.fim + 0.3], [1, 1.12, 1.12, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      }
    }
  }
  if (estilo?.enquadramento === "caber") {
    return (
      <AbsoluteFill style={{ background: "#000" }}>
        <AbsoluteFill style={{ filter: "blur(40px) brightness(0.55)", transform: "scale(1.2)" }}>
          <OffthreadVideo src={src} startFrom={s(inicio)} volume={0} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </AbsoluteFill>
        <AbsoluteFill style={{ transform: `scale(${escala})` }}>
          <OffthreadVideo src={src} startFrom={s(inicio)} volume={volume} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ transform: `scale(${escala})`, transformOrigin: seco ? "50% 34%" : undefined }}>
      <OffthreadVideo src={src} startFrom={s(inicio)} volume={volume} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `${estilo?.videoPosX ?? 50}% ${estilo?.videoPosY ?? 50}%` }} />
    </AbsoluteFill>
  );
};

const Broll: React.FC<{ item: Props["broll"][0]; estilo: Estilo }> = ({ item, estilo }) => {
  const frame = useCurrentFrame();
  const dur = s(item.fim - item.inicio);
  const op = interpolate(frame, [0, 6, dur - 6, dur], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (item.url) {
    const z = interpolate(frame, [0, dur], [1, 1.1]);
    return (
      <AbsoluteFill style={{ opacity: op, background: "#000" }}>
        <Img src={item.url} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${z})` }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ opacity: op, background: estilo.fundo, alignItems: "center", justifyContent: "center", padding: 90 }}>
      <div style={{ fontFamily, fontWeight: 900, fontSize: 96, color: estilo.corTexto, textAlign: "center", lineHeight: 1.1 }}>
        <span style={{ borderBottom: `14px solid ${estilo.cor}` }}>{item.texto}</span>
      </div>
    </AbsoluteFill>
  );
};

/** Imagem de referência por cima do vídeo (edição elaborada). O modo "metade" é montado junto com o vídeo, no componente principal. */
const ImagemRef: React.FC<{ item: NonNullable<Props["imagens"]>[0]; dur: number }> = ({ item, dur }) => {
  const frame = useCurrentFrame();
  const entra = spring({ frame, fps: FPS, config: { damping: 15, mass: 0.6 } });
  const sai = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const op = Math.min(entra, sai);
  if (item.modo === "logo") return <Img src={item.url} style={{ position: "absolute", top: 170, left: 240, width: 600, height: 170, objectFit: "contain", opacity: op }} />;
  if (item.modo === "tela") {
    return (
      <AbsoluteFill style={{ background: `rgba(0,0,0,${0.62 * op})`, alignItems: "center", justifyContent: "center" }}>
        <Img src={item.url} style={{ maxWidth: 860, maxHeight: 1380, borderRadius: 44, boxShadow: "0 30px 80px rgba(0,0,0,0.55)", opacity: op, transform: `scale(${0.9 + 0.1 * entra})` }} />
      </AbsoluteFill>
    );
  }
  // card: cartão acima da cabeça, a pessoa continua visível
  return (
    <div style={{ position: "absolute", top: 110, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: op, transform: `translateY(${(1 - entra) * -60}px) scale(${0.92 + 0.08 * entra})` }}>
      <Img src={item.url} style={{ maxWidth: 640, maxHeight: 600, borderRadius: 40, boxShadow: "0 24px 60px rgba(0,0,0,0.5)" }} />
    </div>
  );
};

/** Frase de impacto em tipografia grande: linhas "grandes" ocupam a largura, as outras ficam pequenas (edição elaborada). */
const FraseGrande: React.FC<{ item: NonNullable<Props["frases"]>[0]; dur: number; estilo: Estilo }> = ({ item, dur, estilo }) => {
  const frame = useCurrentFrame();
  const sai = interpolate(frame, [dur - 5, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", top: 250, left: 70, right: 70, textAlign: "center", opacity: sai, fontFamily: `${estilo.tituloFonte || "Montserrat"}, Montserrat, Arial, sans-serif`, fontWeight: 900, textTransform: "uppercase", color: "#F6E6CB", textShadow: "0 8px 28px rgba(0,0,0,0.55)", letterSpacing: -1 }}>
      {item.linhas.map((l, i) => {
        const e = spring({ frame: frame - i * 3, fps: FPS, config: { damping: 12, mass: 0.5 } });
        const tam = l.grande ? Math.max(90, Math.min(190, Math.round(940 / (Math.max(3, l.t.length) * 0.8)))) : 66;
        return <div key={i} style={{ fontSize: tam, lineHeight: l.grande ? 0.98 : 1.12, opacity: e, transform: `scale(${0.8 + 0.2 * e})` }}>{l.t}</div>;
      })}
    </div>
  );
};

export const VideoEsteira: React.FC<Props> = (p) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { estilo } = p;
  const durTitulo = estilo.tituloDuracao ?? 2.6;
  const ganchoFim = durTitulo > 0 ? s(durTitulo) : Number.MAX_SAFE_INTEGER; // 0 = título o vídeo todo
  const tituloComFundo = estilo.tituloFundo !== false;
  const ctaIni = durationInFrames - s(Math.max(1, Math.min(10, estilo.ctaDuracao ?? 2.8)));
  const ctaPos: React.CSSProperties = estilo.ctaPos === "topo" ? { top: 180 } : estilo.ctaPos === "meio" ? { top: "45%" } : { bottom: 220 };
  const react = p.modo === "react" && p.viral;
  const fimReact = react ? s(p.soFalaDe ?? p.duracao) : 0;
  const tAgora = frame / FPS;
  const imagens = p.capa ? [] : (p.imagens ?? []);
  const frases = p.capa ? [] : (p.frases ?? []);
  const metade = imagens.find((m) => m.modo === "metade" && tAgora >= m.inicio && tAgora < m.fim);
  // a legenda some enquanto há frase grande ou imagem em tela cheia por cima
  const fraseAtiva = frases.some((f) => tAgora >= f.inicio && tAgora < f.fim) || imagens.some((m) => m.modo === "tela" && tAgora >= m.inicio && tAgora < m.fim);
  const topoLegenda = react && frame < fimReact ? (estilo.reactLayout === "empilhado" ? "47%" : "62%") : estilo.posY != null ? `${Math.max(5, estilo.posY - 6)}%` : estilo.legendaPos === "meio" ? "45%" : "64%";

  return (
    <AbsoluteFill style={{ background: estilo.fundo }}>
      {react ? (
        <>
          <Sequence durationInFrames={fimReact || durationInFrames}>
            {estilo.reactLayout === "empilhado" ? (
              <AbsoluteFill>
                <div style={{ position: "absolute", top: 0, left: 0, width: 1080, height: 960, overflow: "hidden" }}>
                  <OffthreadVideo src={p.viral!} volume={estilo.volumeViral ?? 0.55} style={{ width: "100%", height: "100%", objectFit: "cover" }} endAt={s(p.viralDur ?? p.duracao)} />
                </div>
                <div style={{ position: "absolute", top: 960, left: 0, width: 1080, height: 960, overflow: "hidden", borderTop: `8px solid ${estilo.cor}` }}>
                  <Fonte src={p.fonte} inicio={p.inicio} duracao={p.duracao} destaques={[]} zoom={false} />
                </div>
              </AbsoluteFill>
            ) : (
              <AbsoluteFill>
                <OffthreadVideo src={p.viral!} volume={estilo.volumeViral ?? 0.55} style={{ width: "100%", height: "100%", objectFit: "cover" }} endAt={s(p.viralDur ?? p.duracao)} />
                <div style={{ position: "absolute", right: 40, bottom: 300, width: 400, height: 560, borderRadius: 32, overflow: "hidden", border: `6px solid ${estilo.cor}` }}>
                  <Fonte src={p.fonte} inicio={p.inicio} duracao={p.duracao} destaques={[]} zoom={false} />
                </div>
              </AbsoluteFill>
            )}
          </Sequence>
          {fimReact < durationInFrames && (
            <Sequence from={fimReact}>
              <Fonte src={p.fonte} inicio={p.inicio + (p.soFalaDe ?? 0)} duracao={p.duracao} destaques={p.destaques.map((d) => ({ inicio: d.inicio - (p.soFalaDe ?? 0), fim: d.fim - (p.soFalaDe ?? 0) }))} zoom={estilo.zoom} estilo={estilo} />
            </Sequence>
          )}
        </>
      ) : (
        <>
          {/* modo "metade": a imagem fica em cima e a pessoa é reenquadrada na metade de baixo */}
          <div style={{ position: "absolute", left: 0, width: 1080, top: metade ? 860 : 0, height: metade ? 1060 : 1920, overflow: "hidden" }}>
            <Fonte src={p.fonte} inicio={p.inicio} duracao={p.duracao} destaques={p.destaques} zoom={estilo.zoom} estilo={estilo} enquadres={metade ? [{ inicio: 0, zoom: 1 }] : p.enquadres} />
          </div>
          {metade && <Img src={metade.url} style={{ position: "absolute", top: 0, left: 0, width: 1080, height: 860, objectFit: "cover" }} />}
        </>
      )}

      {imagens.filter((m) => m.modo !== "metade").map((m, i) => (
        <Sequence key={`ref${i}`} from={s(m.inicio)} durationInFrames={Math.max(1, s(m.fim - m.inicio))}>
          <ImagemRef item={m} dur={Math.max(1, s(m.fim - m.inicio))} />
        </Sequence>
      ))}
      {frases.map((f, i) => (
        <Sequence key={`fr${i}`} from={s(f.inicio)} durationInFrames={Math.max(1, s(f.fim - f.inicio))}>
          <FraseGrande item={f} dur={Math.max(1, s(f.fim - f.inicio))} estilo={estilo} />
        </Sequence>
      ))}

      {!p.capa && p.broll.map((b, i) => (
        <Sequence key={i} from={s(b.inicio)} durationInFrames={Math.max(1, s(b.fim - b.inicio))}>
          <Broll item={b} estilo={estilo} />
        </Sequence>
      ))}

      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)" }} />

      {(p.capa || (estilo.headline !== false && frame < ganchoFim)) && (
        <div style={{ position: "absolute", top: p.capa ? 300 : `${estilo.tituloPosY ?? 8}%`, left: 70, right: 70, textAlign: "center",
          opacity: p.capa ? 1 : durTitulo > 0 ? interpolate(frame, [0, 6, ganchoFim - 8, ganchoFim], [0, 1, 1, 0]) : interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" }) }}>
          <span style={{ fontFamily: `${estilo.tituloFonte || "Montserrat"}, Montserrat, Arial, sans-serif`, fontWeight: estilo.tituloPeso ?? 900,
            fontSize: p.capa ? 120 : (estilo.tituloTamanho ?? 76), lineHeight: tituloComFundo ? 1.05 : 1.12,
            color: estilo.tituloCorTexto ?? "#000", background: tituloComFundo ? (estilo.tituloCorFundo ?? estilo.cor) : undefined,
            padding: tituloComFundo ? "10px 26px" : 0, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone",
            WebkitTextStroke: !tituloComFundo && (estilo.tituloContorno ?? 4) ? `${estilo.tituloContorno ?? 4}px #000` : undefined, paintOrder: "stroke",
            textShadow: tituloComFundo ? undefined : "0 6px 18px rgba(0,0,0,0.65)",
            textTransform: estilo.tituloMaiusculas === false ? "none" : "uppercase" }}>{p.tituloCapa}</span>
        </div>
      )}

      {!p.capa && !fraseAtiva && <Legenda palavras={p.palavras} estilo={estilo} topo={metade ? "50%" : topoLegenda} />}

      {estilo.logoUrl && (
        <Img src={estilo.logoUrl} style={{ position: "absolute", top: 60, right: 60, height: 90, opacity: 0.92 }} />
      )}

      {!p.capa && estilo.ctaAtivo !== false && !!estilo.cta?.trim() && frame >= ctaIni && (
        <div style={{ position: "absolute", ...ctaPos, left: 80, right: 80, display: "flex", justifyContent: "center",
          transform: `translateY(${interpolate(frame, [ctaIni, ctaIni + 10], [80, 0], { extrapolateRight: "clamp" })}px)` }}>
          <div style={{ fontFamily: `${estilo.ctaFonte || estilo.fonte || "Montserrat"}, Montserrat, Arial, sans-serif`, fontWeight: 900, fontSize: estilo.ctaTamanho ?? 52, color: estilo.ctaCorTexto ?? "#000", background: estilo.ctaCorFundo ?? estilo.cor, borderRadius: 24, padding: "22px 36px", textAlign: "center" }}>
            {estilo.cta}
          </div>
        </div>
      )}

      {!p.capa && estilo.barraProgresso && (
        <div style={{ position: "absolute", left: 0, bottom: 0, height: 12, width: `${(frame / durationInFrames) * 100}%`, background: estilo.cor }} />
      )}
    </AbsoluteFill>
  );
};
