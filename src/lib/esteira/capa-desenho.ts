/** Desenho da capa 1080x1920 num canvas. Usado no editor de capa do Farol (navegador) e pelo editor do PC (Remotion),
 *  para a capa automática sair idêntica à do editor. worker-video/remotion/capa-desenho.ts é cópia deste arquivo. */

export type CapaLayout = {
  texto: string;
  layout: "caixa" | "faixa" | "grande" | "degrade" | "limpo" | "duplo";
  /** Só no layout "duplo" (duas linhas com estilos diferentes, ex.: HOLDING em negrito + "Do Neymar" em serifa na caixa). A 1ª linha usa fonte/peso/corTexto e, se caixa1, corFundo. */
  fonte2?: string; peso2?: number; corTexto2?: string; corFundo2?: string; maiusculas2?: boolean; caixa1?: boolean; escala2?: number;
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

export const W = 1080, H = 1920;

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

export type Caixas = { texto?: [number, number, number, number]; logo?: [number, number, number, number] };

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
  if (L.layout === "duplo" && L.texto.trim()) {
    // 1ª linha = destaque; o resto = complemento. Sem quebra de linha no texto, divide perto do meio.
    let [a, ...resto] = L.texto.trim().split("\n");
    let b = resto.join(" ").trim();
    if (!b) {
      const p = a.split(/\s+/);
      if (p.length > 1) {
        let melhor = 1, dif = Infinity;
        for (let i = 1; i < p.length; i++) { const d = Math.abs(p.slice(0, i).join(" ").length - p.slice(i).join(" ").length); if (d < dif) { dif = d; melhor = i; } }
        b = p.slice(melhor).join(" "); a = p.slice(0, melhor).join(" ");
      }
    }
    const maxW = L.largura * W;
    const tam2 = L.tamanho * (L.escala2 ?? 1);
    const blocos = [
      { t: L.maiusculas ? a.toUpperCase() : a, fonte: `${L.peso} ${L.tamanho}px "${L.fonte}", Montserrat, Arial, sans-serif`, tam: L.tamanho, cor: L.corTexto, caixa: L.caixa1 ? L.corFundo : null },
      { t: L.maiusculas2 ? b.toUpperCase() : b, fonte: `${L.peso2 ?? 400} ${tam2}px "${L.fonte2 ?? "Lora"}", Georgia, serif`, tam: tam2, cor: L.corTexto2 ?? "#FFFFFF", caixa: L.corFundo2 ?? "#111111" },
    ].filter((x) => x.t.trim());
    const linhas: { t: string; w: number; lh: number; b: (typeof blocos)[0] }[] = [];
    for (const bl of blocos) { ctx.font = bl.fonte; for (const ln of quebrar(ctx, bl.t, maxW)) linhas.push({ t: ln, w: ctx.measureText(ln).width, lh: bl.tam * 1.22, b: bl }); }
    const alturaTotal = linhas.reduce((s, l) => s + l.lh, 0);
    let y = L.y * H - alturaTotal / 2;
    const topo = y;
    const maior = Math.max(...linhas.map((l) => l.w));
    ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.lineJoin = "round";
    for (const l of linhas) {
      ctx.font = l.b.fonte;
      const x0 = L.x * W - l.w / 2;
      const pad = l.b.tam * 0.2;
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
      if (l.b.caixa) { ctx.fillStyle = l.b.caixa; ctx.fillRect(x0 - pad, y, l.w + pad * 2, l.lh); }
      else { ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = l.b.tam * 0.22; }
      ctx.fillStyle = l.b.cor;
      ctx.fillText(l.t, x0, y + l.lh / 2 + l.b.tam * 0.03);
      y += l.lh;
    }
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
    const padG = L.tamanho * 0.25;
    caixas.texto = [L.x * W - maior / 2 - padG, topo - padG, maior + padG * 2, alturaTotal + padG * 2];
  } else if (texto.trim()) {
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
