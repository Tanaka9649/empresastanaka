import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import "@fontsource/montserrat/latin-700.css";
import "@fontsource/montserrat/latin-900.css";

const fontFamily = "Montserrat, Arial, sans-serif";

export type Palavra = { t: string; ini: number; fim: number };
export type Estilo = {
  cor: string; corTexto: string; fundo: string; logoUrl: string | null;
  legendaPos: "baixo" | "meio"; cta: string; barraProgresso: boolean; zoom: boolean; reactLayout: "empilhado" | "pip";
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
};

const FPS = 30;
const s = (seg: number) => Math.max(0, Math.round(seg * FPS));

function blocos(palavras: Palavra[]) {
  const out: Palavra[][] = [];
  let atual: Palavra[] = [];
  for (const p of palavras) {
    const prev = atual[atual.length - 1];
    const pausa = prev && p.ini - prev.fim > 0.6;
    const chars = atual.reduce((n, x) => n + x.t.length, 0);
    if (atual.length && (atual.length >= 3 || pausa || chars + p.t.length > 18 || /[.!?]$/.test(prev?.t ?? ""))) {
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
  const bs = React.useMemo(() => blocos(palavras), [palavras]);
  const bloco = bs.find((b) => t >= b[0].ini - 0.05 && t <= b[b.length - 1].fim + 0.25);
  if (!bloco) return null;
  const entrada = spring({ frame: frame - s(bloco[0].ini), fps: FPS, config: { damping: 14, mass: 0.6 } });
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: topo, display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 18, transform: `scale(${0.85 + 0.15 * entrada})` }}>
      {bloco.map((p, i) => {
        const ativa = t >= p.ini && t <= p.fim + 0.05;
        return (
          <span key={i} style={{
            fontFamily, fontWeight: 900, fontSize: 82, lineHeight: 1.05, textTransform: "uppercase",
            color: ativa ? estilo.cor : estilo.corTexto,
            WebkitTextStroke: "3px rgba(0,0,0,0.85)", paintOrder: "stroke",
            textShadow: "0 6px 18px rgba(0,0,0,0.65)",
          }}>{p.t.replace(/[.,;:]$/, "")}</span>
        );
      })}
    </div>
  );
};

const Fonte: React.FC<{ src: string; inicio: number; duracao: number; destaques: Props["destaques"]; zoom: boolean; volume?: number }> = ({ src, inicio, destaques, zoom, volume = 1 }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  let escala = 1;
  if (zoom) {
    for (const d of destaques) {
      if (t >= d.inicio - 0.3 && t <= d.fim + 0.3) {
        escala = interpolate(t, [d.inicio - 0.3, d.inicio, d.fim, d.fim + 0.3], [1, 1.12, 1.12, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      }
    }
  }
  return (
    <AbsoluteFill style={{ transform: `scale(${escala})` }}>
      <OffthreadVideo src={src} startFrom={s(inicio)} volume={volume} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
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

export const VideoEsteira: React.FC<Props> = (p) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { estilo } = p;
  const ganchoFim = s(2.6);
  const ctaIni = durationInFrames - s(2.8);
  const react = p.modo === "react" && p.viral;
  const fimReact = react ? s(p.soFalaDe ?? p.duracao) : 0;
  const topoLegenda = react && frame < fimReact ? (estilo.reactLayout === "empilhado" ? "47%" : "62%") : estilo.legendaPos === "meio" ? "45%" : "64%";

  return (
    <AbsoluteFill style={{ background: estilo.fundo }}>
      {react ? (
        <>
          <Sequence durationInFrames={fimReact || durationInFrames}>
            {estilo.reactLayout === "empilhado" ? (
              <AbsoluteFill>
                <div style={{ position: "absolute", top: 0, left: 0, width: 1080, height: 960, overflow: "hidden" }}>
                  <OffthreadVideo src={p.viral!} volume={0.55} style={{ width: "100%", height: "100%", objectFit: "cover" }} endAt={s(p.viralDur ?? p.duracao)} />
                </div>
                <div style={{ position: "absolute", top: 960, left: 0, width: 1080, height: 960, overflow: "hidden", borderTop: `8px solid ${estilo.cor}` }}>
                  <Fonte src={p.fonte} inicio={p.inicio} duracao={p.duracao} destaques={[]} zoom={false} />
                </div>
              </AbsoluteFill>
            ) : (
              <AbsoluteFill>
                <OffthreadVideo src={p.viral!} volume={0.55} style={{ width: "100%", height: "100%", objectFit: "cover" }} endAt={s(p.viralDur ?? p.duracao)} />
                <div style={{ position: "absolute", right: 40, bottom: 300, width: 400, height: 560, borderRadius: 32, overflow: "hidden", border: `6px solid ${estilo.cor}` }}>
                  <Fonte src={p.fonte} inicio={p.inicio} duracao={p.duracao} destaques={[]} zoom={false} />
                </div>
              </AbsoluteFill>
            )}
          </Sequence>
          {fimReact < durationInFrames && (
            <Sequence from={fimReact}>
              <Fonte src={p.fonte} inicio={p.inicio + (p.soFalaDe ?? 0)} duracao={p.duracao} destaques={p.destaques.map((d) => ({ inicio: d.inicio - (p.soFalaDe ?? 0), fim: d.fim - (p.soFalaDe ?? 0) }))} zoom={estilo.zoom} />
            </Sequence>
          )}
        </>
      ) : (
        <Fonte src={p.fonte} inicio={p.inicio} duracao={p.duracao} destaques={p.destaques} zoom={estilo.zoom} />
      )}

      {!p.capa && p.broll.map((b, i) => (
        <Sequence key={i} from={s(b.inicio)} durationInFrames={Math.max(1, s(b.fim - b.inicio))}>
          <Broll item={b} estilo={estilo} />
        </Sequence>
      ))}

      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)" }} />

      {(p.capa || frame < ganchoFim) && (
        <div style={{ position: "absolute", top: p.capa ? 300 : 150, left: 70, right: 70, textAlign: "center",
          opacity: p.capa ? 1 : interpolate(frame, [0, 6, ganchoFim - 8, ganchoFim], [0, 1, 1, 0]) }}>
          <span style={{ fontFamily, fontWeight: 900, fontSize: p.capa ? 120 : 76, lineHeight: 1.05, color: "#000", background: estilo.cor,
            padding: "10px 26px", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone", textTransform: "uppercase" }}>{p.tituloCapa}</span>
        </div>
      )}

      {!p.capa && <Legenda palavras={p.palavras} estilo={estilo} topo={topoLegenda} />}

      {estilo.logoUrl && (
        <Img src={estilo.logoUrl} style={{ position: "absolute", top: 60, right: 60, height: 90, opacity: 0.92 }} />
      )}

      {!p.capa && frame >= ctaIni && (
        <div style={{ position: "absolute", bottom: 220, left: 80, right: 80, display: "flex", justifyContent: "center",
          transform: `translateY(${interpolate(frame, [ctaIni, ctaIni + 10], [80, 0], { extrapolateRight: "clamp" })}px)` }}>
          <div style={{ fontFamily, fontWeight: 900, fontSize: 52, color: "#000", background: estilo.cor, borderRadius: 24, padding: "22px 36px", textAlign: "center" }}>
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
