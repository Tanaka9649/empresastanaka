"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { ImageUp, Loader2, RefreshCw, Save, Sparkles, X } from "lucide-react";

/** Capa 1080x1920 desenhada no navegador: fundo (quadro do vídeo ou foto), texto em vários layouts e logo. */

export type CapaLayout = {
  texto: string;
  layout: "caixa" | "faixa" | "grande" | "degrade" | "limpo";
  fonte: string; peso: number; tamanho: number; maiusculas: boolean;
  corTexto: string; corFundo: string; alinhamento: "centro" | "esquerda";
  x: number; y: number; largura: number; // 0..1
  escurecer: number; // 0..80 %
  fundoTipo: "video" | "imagem"; tempo: number; zoom: number;
  logo: boolean; logoX: number; logoY: number; logoTam: number;
};

export const LAYOUT_PADRAO: CapaLayout = {
  texto: "", layout: "caixa", fonte: "Montserrat", peso: 900, tamanho: 120, maiusculas: true,
  corTexto: "#000000", corFundo: "#3DFF2E", alinhamento: "centro", x: 0.5, y: 0.25, largura: 0.82,
  escurecer: 0, fundoTipo: "video", tempo: 1, zoom: 1, logo: true, logoX: 0.5, logoY: 0.9, logoTam: 0.16,
};

const FONTES = ["Montserrat", "Inter", "Poppins", "Anton", "Bebas Neue", "Oswald", "Archivo Black"];
const W = 1080, H = 1920;
const POS_Y = { topo: 0.2, meio: 0.48, baixo: 0.74 } as const;

let fontesCarregadas = false;
function carregarFontes() {
  if (fontesCarregadas || typeof document === "undefined") return;
  fontesCarregadas = true;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;900&family=Inter:wght@400;600;700;900&family=Poppins:wght@400;600;700;900&family=Anton&family=Bebas+Neue&family=Oswald:wght@400;600;700&family=Archivo+Black&display=swap";
  document.head.appendChild(l);
}

function quebrar(ctx: CanvasRenderingContext2D, texto: string, max: number) {
  const linhas: string[] = [];
  for (const par of texto.split("\n")) {
    let atual = "";
    for (const p of par.split(/\s+/).filter(Boolean)) {
      const t = atual ? `${atual} ${p}` : p;
      if (ctx.measureText(t).width > max && atual) { linhas.push(atual); atual = p; } else atual = t;
    }
    if (atual) linhas.push(atual);
  }
  return linhas;
}

type Caixas = { texto?: [number, number, number, number]; logo?: [number, number, number, number] };

/** Desenha a capa. Devolve as áreas do texto e da logo (para arrastar). */
export function desenharCapa(ctx: CanvasRenderingContext2D, L: CapaLayout, fundo: CanvasImageSource | null, logo: HTMLImageElement | null): Caixas {
  const caixas: Caixas = {};
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#111";
  ctx.fillRect(0, 0, W, H);
  if (fundo) {
    const sw = (fundo as HTMLVideoElement).videoWidth || (fundo as HTMLImageElement).naturalWidth || W;
    const sh = (fundo as HTMLVideoElement).videoHeight || (fundo as HTMLImageElement).naturalHeight || H;
    const esc = Math.max(W / sw, H / sh) * (L.zoom || 1);
    const dw = sw * esc, dh = sh * esc;
    try { ctx.drawImage(fundo, (W - dw) / 2, (H - dh) / 2, dw, dh); } catch { /* quadro ainda não carregou */ }
  }
  if (L.escurecer > 0) { ctx.fillStyle = `rgba(0,0,0,${L.escurecer / 100})`; ctx.fillRect(0, 0, W, H); }

  const texto = L.maiusculas ? L.texto.toUpperCase() : L.texto;
  if (texto.trim()) {
    ctx.font = `${L.peso} ${L.tamanho}px "${L.fonte}", Montserrat, Arial, sans-serif`;
    ctx.textBaseline = "middle";
    const maxW = L.largura * W;
    const linhas = quebrar(ctx, texto, maxW);
    const lh = L.tamanho * 1.12;
    const alturaTotal = linhas.length * lh;
    const cy = L.y * H;
    const topo = cy - alturaTotal / 2;
    const larguras = linhas.map((l) => ctx.measureText(l).width);
    const maior = Math.max(...larguras);
    const esquerda = L.alinhamento === "esquerda";
    const baseX = esquerda ? L.x * W - maxW / 2 : L.x * W;
    const pad = L.tamanho * 0.22;

    if (L.layout === "degrade") {
      const g = ctx.createLinearGradient(0, topo - H * 0.25, 0, topo + alturaTotal + H * 0.25);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, "rgba(0,0,0,0.78)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, topo - H * 0.25, W, alturaTotal + H * 0.5);
    }
    if (L.layout === "faixa") {
      ctx.fillStyle = L.corFundo;
      ctx.fillRect(0, topo - pad * 1.6, W, alturaTotal + pad * 3.2);
    }
    linhas.forEach((ln, i) => {
      const y = topo + lh * i + lh / 2;
      const lw = larguras[i];
      const x0 = esquerda ? baseX : baseX - lw / 2;
      if (L.layout === "caixa") {
        ctx.fillStyle = L.corFundo;
        const r = pad * 0.5;
        const bx = x0 - pad, by = y - lh / 2 + lh * 0.04, bw = lw + pad * 2, bh = lh * 0.96;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, r) : ctx.rect(bx, by, bw, bh);
        ctx.fill();
      }
      ctx.lineJoin = "round";
      ctx.shadowColor = "transparent";
      if (L.layout === "grande") {
        ctx.lineWidth = Math.max(6, L.tamanho * 0.1);
        ctx.strokeStyle = L.corFundo;
        ctx.strokeText(ln, x0, y);
      }
      if (L.layout === "limpo" || L.layout === "degrade") { ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = L.tamanho * 0.25; }
      ctx.fillStyle = L.corTexto;
      ctx.textAlign = "left";
      ctx.fillText(ln, x0, y);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
    });
    const xMin = esquerda ? baseX : baseX - maior / 2;
    caixas.texto = [xMin - pad, topo - pad, maior + pad * 2, alturaTotal + pad * 2];
  }

  if (L.logo && logo && logo.naturalWidth) {
    const lw = L.logoTam * W;
    const lh = lw * (logo.naturalHeight / logo.naturalWidth);
    const lx = L.logoX * W - lw / 2, ly = L.logoY * H - lh / 2;
    try { ctx.drawImage(logo, lx, ly, lw, lh); caixas.logo = [lx, ly, lw, lh]; } catch { /* logo sem permissão */ }
  }
  return caixas;
}

async function enviarCapa(jobId: string, blob: Blob, nome = "capa.jpg") {
  const r = await upload(`esteira/capas/${jobId}-${nome}`, blob, { access: "public", handleUploadUrl: "/api/esteira/capa-upload", contentType: blob.type || "image/jpeg" });
  return r.url;
}

async function salvarNoJob(conta: string, id: string, url: string, layout: CapaLayout | null) {
  const r = await fetch("/api/esteira", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "capa_salvar", conta, id, url, layout }) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error ?? "Não consegui salvar a capa.");
}

function carregarImagem(src: string, cors: boolean) {
  return new Promise<HTMLImageElement>((ok, erro) => {
    const im = new Image();
    if (cors) im.crossOrigin = "anonymous";
    im.onload = () => ok(im);
    im.onerror = () => erro(new Error("Não consegui carregar a imagem."));
    im.src = src;
  });
}

/** Vídeo escondido para tirar quadros (com CORS, para o canvas poder exportar). */
function useVideo(src: string | null) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [pronto, setPronto] = useState(false);
  const [duracao, setDuracao] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    if (!src) return;
    const v = document.createElement("video");
    v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = src;
    v.onloadeddata = () => { setDuracao(v.duration || 0); setPronto(true); };
    v.onerror = () => setErro("Não consegui abrir o vídeo para tirar o quadro.");
    ref.current = v;
    return () => { v.removeAttribute("src"); v.load(); };
  }, [src]);
  const irPara = useCallback((t: number) => new Promise<void>((ok) => {
    const v = ref.current;
    if (!v) return ok();
    const alvo = Math.max(0, Math.min((v.duration || t) - 0.05, t));
    if (Math.abs(v.currentTime - alvo) < 0.02) return ok();
    const fim = () => { v.removeEventListener("seeked", fim); ok(); };
    v.addEventListener("seeked", fim);
    v.currentTime = alvo;
  }), []);
  return { video: ref, pronto, duracao, erro, irPara };
}

const inp = "h-8 w-full rounded-md border border-border bg-background px-2 text-xs";
function Campo({ t, children }: { t: string; children: React.ReactNode }) {
  return <label className="block space-y-1"><span className="text-[11px] font-medium text-muted-foreground">{t}</span>{children}</label>;
}
function Faixa({ t, v, min, max, step = 1, on }: { t: string; v: number; min: number; max: number; step?: number; on: (n: number) => void }) {
  return <Campo t={`${t}: ${Number.isInteger(step) ? Math.round(v) : v.toFixed(1)}`}><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(Number(e.target.value))} className="w-full accent-[#39ff14]" /></Campo>;
}
function Escolha<T extends string>({ t, v, ops, on }: { t: string; v: T; ops: [T, string][]; on: (x: T) => void }) {
  return (
    <Campo t={t}>
      <div className="flex flex-wrap gap-1">
        {ops.map(([a, b]) => (
          <button key={a} type="button" onClick={() => on(a)}
            className={`h-7 rounded-md border px-2 text-[11px] ${v === a ? "border-[#39ff14]/50 bg-[#39ff14]/10 text-[#39ff14]" : "border-border text-muted-foreground hover:text-foreground"}`}>{b}</button>
        ))}
      </div>
    </Campo>
  );
}

const MODELOS: { nome: string; l: Partial<CapaLayout> }[] = [
  { nome: "Caixa verde", l: { layout: "caixa", corFundo: "#3DFF2E", corTexto: "#000000", fonte: "Montserrat", peso: 900, maiusculas: true, escurecer: 0 } },
  { nome: "Faixa preta", l: { layout: "faixa", corFundo: "#000000", corTexto: "#FFFFFF", fonte: "Montserrat", peso: 900, maiusculas: true, escurecer: 0 } },
  { nome: "Texto grande", l: { layout: "grande", corFundo: "#000000", corTexto: "#FFFFFF", fonte: "Anton", peso: 400, maiusculas: true, tamanho: 150 } },
  { nome: "Degradê", l: { layout: "degrade", corTexto: "#FFFFFF", fonte: "Poppins", peso: 700, maiusculas: false, y: 0.75 } },
  { nome: "Limpo", l: { layout: "limpo", corTexto: "#FFFFFF", fonte: "Inter", peso: 700, maiusculas: false, escurecer: 25 } },
];

/* ---------------- Editor ---------------- */

export function CapaEditor({ conta, jobId, videoUrl, logoUrl, inicial, onFechar, onSalvo }: {
  conta: string; jobId: string; videoUrl: string | null; logoUrl: string | null; inicial: CapaLayout;
  onFechar: () => void; onSalvo: () => void;
}) {
  const [L, setL] = useState<CapaLayout>(inicial);
  const set = <K extends keyof CapaLayout>(k: K, v: CapaLayout[K]) => setL((o) => ({ ...o, [k]: v }));
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const caixas = useRef<Caixas>({});
  const { video, pronto, duracao, erro: erroVideo, irPara } = useVideo(L.fundoTipo === "video" ? videoUrl : null);
  const [foto, setFoto] = useState<HTMLImageElement | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const arrasto = useRef<{ alvo: "texto" | "logo"; dx: number; dy: number } | null>(null);

  useEffect(() => { carregarFontes(); }, []);
  useEffect(() => {
    if (!logoUrl) return;
    carregarImagem(logoUrl, true).then(setLogo).catch(() => setMsg("A logo da configuração não pôde ser usada aqui. Suba a logo pelo botão abaixo."));
  }, [logoUrl]);

  const desenhar = useCallback(async () => {
    const c = canvas.current;
    if (!c) return;
    try { await document.fonts.load(`${L.peso} 60px "${L.fonte}"`); } catch { /* segue com a reserva */ }
    if (L.fundoTipo === "video" && pronto) await irPara(L.tempo);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    caixas.current = desenharCapa(ctx, L, L.fundoTipo === "video" ? video.current : foto, logo);
  }, [L, pronto, irPara, video, foto, logo]);

  useEffect(() => { void desenhar(); }, [desenhar]);

  function ponto(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  }
  const dentro = (p: number[], b?: [number, number, number, number]) => !!b && p[0] >= b[0] && p[0] <= b[0] + b[2] && p[1] >= b[1] && p[1] <= b[1] + b[3];
  function inicioArrasto(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = ponto(e);
    if (dentro(p, caixas.current.logo)) arrasto.current = { alvo: "logo", dx: p[0] - L.logoX * W, dy: p[1] - L.logoY * H };
    else if (dentro(p, caixas.current.texto)) {
      const cx = L.alinhamento === "esquerda" ? L.x * W : L.x * W;
      arrasto.current = { alvo: "texto", dx: p[0] - cx, dy: p[1] - L.y * H };
    } else return;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moverArrasto(e: React.PointerEvent<HTMLCanvasElement>) {
    const a = arrasto.current;
    if (!a) return;
    const p = ponto(e);
    const nx = Math.max(0, Math.min(1, (p[0] - a.dx) / W)), ny = Math.max(0, Math.min(1, (p[1] - a.dy) / H));
    if (a.alvo === "logo") setL((o) => ({ ...o, logoX: nx, logoY: ny }));
    else setL((o) => ({ ...o, x: nx, y: ny }));
  }

  async function salvar() {
    const c = canvas.current;
    if (!c) return;
    setSalvando(true); setMsg(null);
    try {
      await desenhar();
      const blob = await new Promise<Blob | null>((ok) => { try { c.toBlob(ok, "image/jpeg", 0.9); } catch { ok(null); } });
      if (!blob) throw new Error("O navegador bloqueou a exportação da imagem (vídeo ou logo sem permissão). Use uma foto de fundo enviada por você.");
      const url = await enviarCapa(jobId, blob);
      await salvarNoJob(conta, jobId, url, L);
      onSalvo();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Falhou ao salvar.");
    } finally { setSalvando(false); }
  }

  const max = Math.max(1, duracao || 30);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onFechar}>
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-card" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold">Editar capa</h3>
          <button onClick={onFechar} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid min-h-0 flex-1 gap-4 overflow-auto p-4 md:grid-cols-[minmax(0,320px)_1fr]">
          <div className="space-y-2">
            <canvas ref={canvas} width={W} height={H} onPointerDown={inicioArrasto} onPointerMove={moverArrasto} onPointerUp={() => (arrasto.current = null)}
              className="aspect-[9/16] w-full cursor-move touch-none rounded-lg border border-border bg-black" />
            <p className="text-[11px] text-muted-foreground">Arraste o texto e a logo direto na capa.</p>
            {L.fundoTipo === "video" && (erroVideo || !videoUrl) && <p className="text-[11px] text-amber-600">{erroVideo ?? "Este vídeo ainda não tem arquivo final."} Use uma foto de fundo.</p>}
          </div>
          <div className="space-y-4">
            <Campo t="Modelos de layout">
              <div className="flex flex-wrap gap-1">
                {MODELOS.map((m) => <button key={m.nome} type="button" onClick={() => setL((o) => ({ ...o, ...m.l }))} className="h-7 rounded-md border border-border px-2 text-[11px] hover:border-[#39ff14]/60">{m.nome}</button>)}
              </div>
            </Campo>
            <Campo t="Texto da capa"><textarea rows={2} value={L.texto} onChange={(e) => set("texto", e.target.value)} className="w-full rounded-md border border-border bg-background p-2 text-sm" /></Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Escolha t="Estilo do texto" v={L.layout} on={(v) => set("layout", v)} ops={[["caixa", "Caixa"], ["faixa", "Faixa"], ["grande", "Contorno"], ["degrade", "Degradê"], ["limpo", "Limpo"]]} />
              <Escolha t="Posição" v={L.y < 0.35 ? "topo" : L.y < 0.62 ? "meio" : "baixo"} on={(v) => set("y", POS_Y[v as keyof typeof POS_Y])} ops={[["topo", "Topo"], ["meio", "Meio"], ["baixo", "Baixo"]]} />
              <Campo t="Fonte"><select className={inp} value={L.fonte} onChange={(e) => set("fonte", e.target.value)}>{FONTES.map((f) => <option key={f}>{f}</option>)}</select></Campo>
              <Campo t="Peso"><select className={inp} value={L.peso} onChange={(e) => set("peso", Number(e.target.value))}>{[[400, "Normal"], [600, "Semi-negrito"], [700, "Negrito"], [900, "Extra-negrito"]].map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></Campo>
              <Faixa t="Tamanho" v={L.tamanho} min={50} max={220} on={(n) => set("tamanho", n)} />
              <Faixa t="Largura do texto %" v={L.largura * 100} min={40} max={96} on={(n) => set("largura", n / 100)} />
              <Campo t="Cor do texto"><input type="color" value={L.corTexto} onChange={(e) => set("corTexto", e.target.value)} className="h-8 w-full rounded-md border border-border bg-background" /></Campo>
              <Campo t={L.layout === "grande" ? "Cor do contorno" : "Cor da caixa/faixa"}><input type="color" value={L.corFundo} onChange={(e) => set("corFundo", e.target.value)} className="h-8 w-full rounded-md border border-border bg-background" /></Campo>
              <Escolha t="Alinhamento" v={L.alinhamento} on={(v) => set("alinhamento", v)} ops={[["centro", "Centro"], ["esquerda", "Esquerda"]]} />
              <label className="flex items-center gap-2 self-end text-xs"><input type="checkbox" checked={L.maiusculas} onChange={(e) => set("maiusculas", e.target.checked)} /> MAIÚSCULAS</label>
            </div>

            <div className="space-y-3 border-t border-border pt-3">
              <Escolha t="Fundo" v={L.fundoTipo} on={(v) => set("fundoTipo", v)} ops={[["video", "Quadro do vídeo"], ["imagem", "Foto enviada"]]} />
              {L.fundoTipo === "video"
                ? <Faixa t="Momento do vídeo (s)" v={L.tempo} min={0} max={max} step={0.1} on={(n) => set("tempo", n)} />
                : (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs hover:border-[#39ff14]/60">
                    <ImageUp className="h-3.5 w-3.5" /> {foto ? "Trocar foto" : "Escolher foto"}
                    <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFoto(await carregarImagem(URL.createObjectURL(f), false)); }} />
                  </label>
                )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Faixa t="Zoom do fundo" v={L.zoom} min={1} max={2} step={0.05} on={(n) => set("zoom", n)} />
                <Faixa t="Escurecer fundo %" v={L.escurecer} min={0} max={80} on={(n) => set("escurecer", n)} />
              </div>
            </div>

            <div className="space-y-3 border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={L.logo} onChange={(e) => set("logo", e.target.checked)} /> Mostrar logo</label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs hover:border-[#39ff14]/60">
                  <ImageUp className="h-3.5 w-3.5" /> Subir logo
                  <input type="file" accept="image/png,image/webp,image/jpeg,image/svg+xml" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setLogo(await carregarImagem(URL.createObjectURL(f), false)); set("logo", true); setMsg(null); } }} />
                </label>
              </div>
              {L.logo && <Faixa t="Tamanho da logo %" v={L.logoTam * 100} min={6} max={40} on={(n) => set("logoTam", n / 100)} />}
            </div>
            {msg && <p className="text-xs text-amber-600">{msg}</p>}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <button onClick={onFechar} className="h-8 rounded-md border border-border px-3 text-xs">Cancelar</button>
          <button onClick={salvar} disabled={salvando} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#39ff14] px-3 text-xs font-semibold text-black disabled:opacity-50">
            {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salvar capa
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 3 opções da IA ---------------- */

type Opcao = { titulo: string; tempo: number; layout: "caixa" | "faixa" | "grande" | "degrade"; posicao: "topo" | "meio" | "baixo"; motivo?: string };

export function CapaOpcoes({ conta, jobId, videoUrl, logoUrl, base, onFechar, onSalvo, onEditar }: {
  conta: string; jobId: string; videoUrl: string | null; logoUrl: string | null; base: CapaLayout;
  onFechar: () => void; onSalvo: () => void; onEditar: (l: CapaLayout) => void;
}) {
  const { video, pronto, duracao, irPara } = useVideo(videoUrl);
  const [pedido, setPedido] = useState("");
  const [opcoes, setOpcoes] = useState<CapaLayout[] | null>(null);
  const [motivos, setMotivos] = useState<string[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const telas = useRef<(HTMLCanvasElement | null)[]>([]);

  useEffect(() => { carregarFontes(); }, []);
  useEffect(() => { if (logoUrl) carregarImagem(logoUrl, true).then(setLogo).catch(() => {}); }, [logoUrl]);

  const gerar = useCallback(async () => {
    setCarregando(true); setMsg(null);
    try {
      const r = await fetch("/api/esteira", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "capa_opcoes", conta, id: jobId, duracao: duracao || 30, pedido: pedido.trim() || undefined }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "A IA não respondeu.");
      const MOD: Record<string, Partial<CapaLayout>> = {
        caixa: MODELOS[0].l, faixa: MODELOS[1].l, grande: MODELOS[2].l, degrade: MODELOS[3].l,
      };
      setOpcoes((j.opcoes as Opcao[]).map((o) => ({ ...base, ...MOD[o.layout], texto: o.titulo, tempo: o.tempo, fundoTipo: "video", y: POS_Y[o.posicao] ?? 0.25 })));
      setMotivos((j.opcoes as Opcao[]).map((o) => o.motivo ?? ""));
    } catch (e) { setMsg(e instanceof Error ? e.message : "Falhou."); } finally { setCarregando(false); }
  }, [conta, jobId, duracao, pedido, base]);

  useEffect(() => { if (pronto && !opcoes && !carregando) void gerar(); }, [pronto]); // eslint-disable-line react-hooks/exhaustive-deps

  // desenha uma de cada vez (o mesmo vídeo vai para cada momento)
  useEffect(() => {
    if (!opcoes) return;
    let cancelado = false;
    (async () => {
      for (const [i, o] of opcoes.entries()) {
        if (cancelado) return;
        try { await document.fonts.load(`${o.peso} 60px "${o.fonte}"`); } catch { /* reserva */ }
        await irPara(o.tempo);
        const c = telas.current[i];
        const ctx = c?.getContext("2d");
        if (ctx) desenharCapa(ctx, o, video.current, logo);
      }
    })();
    return () => { cancelado = true; };
  }, [opcoes, irPara, video, logo]);

  async function usar(i: number) {
    const c = telas.current[i];
    if (!c || !opcoes) return;
    setSalvando(i); setMsg(null);
    try {
      const blob = await new Promise<Blob | null>((ok) => { try { c.toBlob(ok, "image/jpeg", 0.9); } catch { ok(null); } });
      if (!blob) throw new Error("O navegador bloqueou a exportação da imagem. Abra no editor e use uma foto de fundo.");
      const url = await enviarCapa(jobId, blob);
      await salvarNoJob(conta, jobId, url, opcoes[i]);
      onSalvo();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Falhou."); } finally { setSalvando(null); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onFechar}>
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-card" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="h-4 w-4" /> Novas opções de capa</h3>
          <button onClick={onFechar} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-4 overflow-auto p-4">
          <div className="flex gap-2">
            <input value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="Pedido opcional para a IA (ex.: título mais curto, use um momento com o rosto)" className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs" />
            <button onClick={gerar} disabled={carregando || !pronto} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border px-3 text-xs disabled:opacity-50">
              {carregando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Gerar de novo
            </button>
          </div>
          {!videoUrl && <p className="text-xs text-amber-600">Este vídeo ainda não tem arquivo final para tirar os quadros.</p>}
          {carregando && !opcoes && <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> A IA está pensando em 3 capas (pode levar até 1 minuto)…</p>}
          {opcoes && (
            <div className="grid gap-4 sm:grid-cols-3">
              {opcoes.map((o, i) => (
                <div key={i} className="space-y-2">
                  <canvas ref={(el) => { telas.current[i] = el; }} width={W} height={H} className="aspect-[9/16] w-full rounded-lg border border-border bg-black" />
                  {motivos[i] && <p className="text-[11px] text-muted-foreground">{motivos[i]}</p>}
                  <div className="flex gap-1.5">
                    <button onClick={() => usar(i)} disabled={salvando !== null} className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md bg-[#39ff14] text-xs font-semibold text-black disabled:opacity-50">
                      {salvando === i ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Usar esta
                    </button>
                    <button onClick={() => onEditar(o)} className="h-8 rounded-md border border-border px-2.5 text-xs">Ajustar</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {msg && <p className="text-xs text-amber-600">{msg}</p>}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Bloco no cartão de aprovação ---------------- */

export function CapaControles({ conta, jobId, capaUrl, videoUrl, logoUrl, tituloCapa, layoutSalvo, estilo, onMudou, fundoLimpo }: {
  conta: string; jobId: string; capaUrl: string | null; videoUrl: string | null; logoUrl: string | null;
  tituloCapa: string; layoutSalvo: Partial<CapaLayout> | null; estilo?: { fonte?: string; destaque?: string; cor?: string };
  onMudou: () => void; fundoLimpo?: boolean;
}) {
  const base: CapaLayout = {
    ...LAYOUT_PADRAO,
    ...(estilo?.fonte ? { fonte: estilo.fonte } : {}),
    ...(estilo?.destaque ? { corFundo: estilo.destaque } : {}),
    texto: tituloCapa,
    logo: !!logoUrl,
    ...(layoutSalvo ?? {}),
  };
  const [aberto, setAberto] = useState<null | { tipo: "editor"; l: CapaLayout } | { tipo: "opcoes" }>(null);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const feito = () => { setAberto(null); setVersao((v) => v + 1); onMudou(); };

  async function subir(f: File) {
    setEnviando(true); setMsg(null);
    try {
      const url = await enviarCapa(jobId, f, f.name.replace(/[^\w.-]+/g, "-"));
      await salvarNoJob(conta, jobId, url, null);
      feito();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Falhou."); } finally { setEnviando(false); }
  }

  const botao = "inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[11px] hover:border-[#39ff14]/60";
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        {capaUrl
          ? <img key={versao} src={capaUrl} alt="Capa" className="aspect-[9/16] w-20 shrink-0 rounded-md border border-border object-cover" />
          : <div className="flex aspect-[9/16] w-20 shrink-0 items-center justify-center rounded-md border border-dashed border-border text-[10px] text-muted-foreground">sem capa</div>}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">Capa</span>
          <button type="button" className={botao} onClick={() => setAberto({ tipo: "opcoes" })}><Sparkles className="h-3 w-3" /> 3 novas opções</button>
          <button type="button" className={botao} onClick={() => setAberto({ tipo: "editor", l: base })}><RefreshCw className="h-3 w-3" /> Editar capa</button>
          <label className={`${botao} cursor-pointer`}>
            {enviando ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImageUp className="h-3 w-3" />} Subir capa
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void subir(f); e.target.value = ""; }} />
          </label>
        </div>
      </div>
      {msg && <p className="text-[11px] text-amber-600">{msg}</p>}
      {aberto && fundoLimpo === false && videoUrl && <p className="text-[11px] text-amber-600">Este vídeo foi editado antes da correção da capa: o quadro vem com o título e a legenda do vídeo. Para uma capa limpa, use uma foto de fundo ou peça ajuste para o PC editar de novo.</p>}
      {aberto?.tipo === "editor" && <CapaEditor conta={conta} jobId={jobId} videoUrl={videoUrl} logoUrl={logoUrl} inicial={aberto.l} onFechar={() => setAberto(null)} onSalvo={feito} />}
      {aberto?.tipo === "opcoes" && <CapaOpcoes conta={conta} jobId={jobId} videoUrl={videoUrl} logoUrl={logoUrl} base={base} onFechar={() => setAberto(null)} onSalvo={feito} onEditar={(l) => setAberto({ tipo: "editor", l })} />}
    </div>
  );
}
