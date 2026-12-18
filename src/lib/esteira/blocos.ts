/* Catálogo de blocos do Estúdio de vídeo (compartilhado entre tela e servidor). */

export type TipoFluxo = "cortes" | "noticias" | "react" | "combinar";
export type TipoBloco = "drive" | "estilo" | "cortes" | "noticia" | "react" | "combinar" | "comprimir" | "aprovacao" | "publicar";
export type Porta = { id: string; nome: string; cor: string };

export type EstiloCfg = {
  nome: string;
  legendas: boolean;
  fonte: string;
  peso: number;
  cor: string;
  destaque: string;
  contorno: number;
  corContorno: string;
  fundoTexto: string;
  opacidadeFundo: number; // 0-100
  tamanho: number; // 30-100
  posY: number; // 0-100 %
  posX: number; // 0-100 %
  animacao: "palavra" | "pop" | "nenhuma";
  maiusculas: boolean;
  italico: boolean;
  headline: boolean;
  cta: string;
  barraProgresso: boolean;
  zoom: boolean;
  logoUrl: string | null;
  // legenda
  palavrasPorVez: number; // 1-6
  destaqueTipo: "cor" | "caixa" | "maior" | "sublinhado" | "nenhum";
  opacidadeOutras: number; // 0-100: palavras que não estão sendo faladas
  sombra: boolean;
  // CTA (chamada no final)
  ctaAtivo: boolean;
  ctaDuracao: number; // segundos no fim
  ctaCorTexto: string;
  ctaCorFundo: string;
  ctaFonte: string;
  ctaTamanho: number; // 30-90
  ctaPos: "topo" | "meio" | "baixo";
  // título que aparece no começo do vídeo
  tituloFonte: string;
  tituloPeso: number;
  tituloTamanho: number; // 40-120
  tituloCorTexto: string;
  tituloCorFundo: string;
  tituloFundo: boolean; // caixa atrás do texto
  tituloContorno: number; // usado quando não tem caixa
  tituloMaiusculas: boolean;
  tituloPosY: number; // 5-85 %
  tituloDuracao: number; // segundos no começo; 0 = o vídeo todo
};
export type EnquadramentoCfg = { enquadramento: "preencher" | "caber"; posX: number; posY: number };
export type CortesCfg = EnquadramentoCfg & { resultado: "cortes" | "inteiro"; quantidade: number; duracaoMax: number; removerPausas: boolean; removerRepeticoes: boolean };
export type NoticiaCfg = EnquadramentoCfg & { imagens: boolean; maxImagens: number; removerPausas: boolean };
export type ReactCfg = EnquadramentoCfg & { layout: "empilhado" | "pip"; volumeViral: number };
export type CombinarCfg = EnquadramentoCfg & { quantidade: number };
export type ComprimirCfg = { qualidade: "alta" | "media" | "leve" };
export type AprovacaoCfg = { modo: "manual" | "automatica"; notaMin: number; quemAprova: "eu" | "equipe"; avisarWhats: boolean };
export type PublicarCfg = { contas: string[]; quando: "nome" | "imediato" };

export type Bloco = { id: string; tipo: TipoBloco; x: number; y: number; config: Record<string, unknown> };
export type Ligacao = { id: string; source: string; sourceHandle: string; target: string; targetHandle: string };

export const FONTES = ["Montserrat", "Inter", "Poppins", "Anton", "Bebas Neue"] as const;

export const ESTILO_BASE: EstiloCfg = {
  nome: "Identidade da CP", legendas: true, fonte: "Montserrat", peso: 900, cor: "#FFFFFF", destaque: "#3DFF2E",
  contorno: 3, corContorno: "#000000", fundoTexto: "#000000", opacidadeFundo: 0, tamanho: 60, posY: 70, posX: 50,
  animacao: "palavra", maiusculas: true, italico: false, headline: true, cta: "Siga para mais conteúdos como este",
  barraProgresso: true, zoom: true, logoUrl: null,
  palavrasPorVez: 3, destaqueTipo: "cor", opacidadeOutras: 100, sombra: true,
  ctaAtivo: true, ctaDuracao: 2.8, ctaCorTexto: "#000000", ctaCorFundo: "#3DFF2E", ctaFonte: "Montserrat", ctaTamanho: 52, ctaPos: "baixo",
  tituloFonte: "Montserrat", tituloPeso: 900, tituloTamanho: 76, tituloCorTexto: "#000000", tituloCorFundo: "#3DFF2E", tituloFundo: true,
  tituloContorno: 4, tituloMaiusculas: true, tituloPosY: 8, tituloDuracao: 2.6,
};
const ENQ: EnquadramentoCfg = { enquadramento: "preencher", posX: 50, posY: 50 };

/** Definição de cada bloco: nome, grupo, cor (padrão do construtor de funis), portas e configuração inicial. */
export const BLOCOS: Record<TipoBloco, { nome: string; grupo: string; desc: string; cor: string; fundo: string; entradas: Porta[]; saidas: Porta[]; config: () => Record<string, unknown>; unico?: boolean; acao?: TipoFluxo }> = {
  drive: { nome: "Iniciar · Drive", grupo: "Gatilho", desc: "Começa quando um vídeo chega na pasta do Drive", cor: "#F97316", fundo: "rgba(154,52,18,0.35)", entradas: [], saidas: [{ id: "video", nome: "Vídeo", cor: "#F87171" }], config: () => ({}), unico: true },
  estilo: { nome: "Estilo de vídeo", grupo: "Vídeo", desc: "Legendas, headline, cores e CTA", cor: "#C026D3", fundo: "rgba(134,25,143,0.30)", entradas: [], saidas: [{ id: "estilo", nome: "Estilo", cor: "#C4B5FD" }], config: () => ({ ...ESTILO_BASE }), unico: true },
  cortes: { nome: "Editar vídeo", grupo: "Vídeo", desc: "Vídeo inteiro ou cortes para Reels", cor: "#F59E0B", fundo: "rgba(146,64,14,0.35)", acao: "cortes",
    entradas: [{ id: "video", nome: "Vídeo", cor: "#F87171" }, { id: "estilo", nome: "Estilo de vídeo", cor: "#C4B5FD" }], saidas: [{ id: "videos", nome: "Vídeo ou cortes", cor: "#F87171" }],
    config: (): CortesCfg => ({ ...ENQ, resultado: "cortes", quantidade: 4, duracaoMax: 45, removerPausas: true, removerRepeticoes: true }) },
  noticia: { nome: "Notícia com imagens", grupo: "Vídeo", desc: "Fala da pessoa + imagens de apoio", cor: "#F59E0B", fundo: "rgba(146,64,14,0.35)", acao: "noticias",
    entradas: [{ id: "video", nome: "Vídeo", cor: "#F87171" }, { id: "estilo", nome: "Estilo de vídeo", cor: "#C4B5FD" }], saidas: [{ id: "videos", nome: "Vídeo gerado", cor: "#F87171" }],
    config: (): NoticiaCfg => ({ ...ENQ, imagens: true, maxImagens: 5, removerPausas: true }) },
  react: { nome: "Reagir a virais", grupo: "Vídeo", desc: "Viral + reação da pessoa", cor: "#F59E0B", fundo: "rgba(146,64,14,0.35)", acao: "react",
    entradas: [{ id: "video", nome: "Vídeo", cor: "#F87171" }, { id: "estilo", nome: "Estilo de vídeo", cor: "#C4B5FD" }], saidas: [{ id: "videos", nome: "Vídeos gerados", cor: "#F87171" }],
    config: (): ReactCfg => ({ ...ENQ, layout: "empilhado", volumeViral: 55 }) },
  combinar: { nome: "Combinar trechos", grupo: "Vídeo", desc: "Inícios, meios e finais viram vídeos novos", cor: "#F59E0B", fundo: "rgba(146,64,14,0.35)", acao: "combinar",
    entradas: [{ id: "video", nome: "Trechos", cor: "#F87171" }, { id: "estilo", nome: "Estilo de vídeo", cor: "#C4B5FD" }], saidas: [{ id: "videos", nome: "Vídeos gerados", cor: "#F87171" }],
    config: (): CombinarCfg => ({ ...ENQ, quantidade: 4 }) },
  comprimir: { nome: "Comprimir vídeo", grupo: "Vídeo", desc: "Deixa o arquivo mais leve", cor: "#14B8A6", fundo: "rgba(17,94,89,0.35)",
    entradas: [{ id: "videos", nome: "Vídeo de origem", cor: "#F87171" }], saidas: [{ id: "videos", nome: "Vídeo comprimido", cor: "#F87171" }],
    config: (): ComprimirCfg => ({ qualidade: "media" }), unico: true },
  aprovacao: { nome: "Aprovação", grupo: "Controle", desc: "Pausa até alguém aprovar", cor: "#3B82F6", fundo: "rgba(30,58,138,0.35)",
    entradas: [{ id: "videos", nome: "Conteúdo", cor: "#F87171" }], saidas: [{ id: "aprovado", nome: "Aprovado", cor: "#34D399" }],
    config: (): AprovacaoCfg => ({ modo: "manual", notaMin: 8, quemAprova: "eu", avisarWhats: true }), unico: true },
  publicar: { nome: "Publicar · Vizard", grupo: "Saída", desc: "Instagram, Facebook, YouTube e TikTok", cor: "#A1A1AA", fundo: "rgba(63,63,70,0.45)",
    entradas: [{ id: "midia", nome: "Mídia", cor: "#34D399" }], saidas: [],
    config: (): PublicarCfg => ({ contas: [], quando: "nome" }), unico: true },
};

export const ACAO_POR_FLUXO: Record<TipoFluxo, TipoBloco> = { cortes: "cortes", noticias: "noticia", react: "react", combinar: "combinar" };
export const PASTA_POR_FLUXO: Record<TipoFluxo, string> = { cortes: "Cortes", noticias: "Notícias", react: "Viral", combinar: "Combinar" };

/** Fluxo-modelo: Drive → (Estilo) → ação → Comprimir → Aprovação → Publicar */
export function modelo(tipo: TipoFluxo): { nodes: Bloco[]; edges: Ligacao[] } {
  const acao = ACAO_POR_FLUXO[tipo];
  const n = (id: string, t: TipoBloco, x: number, y: number): Bloco => ({ id, tipo: t, x, y, config: BLOCOS[t].config() });
  const nodes = [n("drive", "drive", 0, 120), n("estilo", "estilo", 0, 330), n("acao", acao, 320, 160), n("aprovacao", "aprovacao", 640, 160), n("publicar", "publicar", 940, 160)];
  const e = (s: string, sh: string, t: string, th: string): Ligacao => ({ id: `${s}-${sh}-${t}-${th}`, source: s, sourceHandle: sh, target: t, targetHandle: th });
  const edges = [e("drive", "video", "acao", "video"), e("estilo", "estilo", "acao", "estilo"), e("acao", "videos", "aprovacao", "videos"), e("aprovacao", "aprovado", "publicar", "midia")];
  return { nodes, edges };
}

/** O que o fluxo pede, já resolvido para o worker e para a publicação. */
export type Resolvido = {
  estilo: EstiloCfg;
  acao: Record<string, unknown> & { tipo: TipoBloco };
  comprimir: ComprimirCfg | null;
  aprovacao: AprovacaoCfg;
  publicar: PublicarCfg | null;
  problemas: string[];
};

export function resolver(tipo: TipoFluxo, nodes: Bloco[], edges: Ligacao[]): Resolvido {
  const problemas: string[] = [];
  const por = (t: TipoBloco) => nodes.find((n) => n.tipo === t);
  const acaoTipo = ACAO_POR_FLUXO[tipo];
  const acao = por(acaoTipo);
  if (!por("drive")) problemas.push("Falta o bloco Iniciar · Drive.");
  if (!acao) problemas.push(`Falta o bloco ${BLOCOS[acaoTipo].nome}.`);
  const ligado = (de?: Bloco, para?: Bloco) => !!de && !!para && edges.some((e) => e.source === de.id && e.target === para.id);
  const est = por("estilo");
  if (acao && est && !ligado(est, acao)) problemas.push("O Estilo de vídeo não está ligado ao bloco de edição.");
  if (acao && por("drive") && !ligado(por("drive"), acao)) problemas.push("O Drive não está ligado ao bloco de edição.");
  const pub = por("publicar");
  if (!pub) problemas.push("Sem bloco Publicar: os vídeos ficam só aprovados, sem postar.");
  return {
    estilo: { ...ESTILO_BASE, ...((est?.config as Partial<EstiloCfg>) ?? {}) },
    acao: { ...(BLOCOS[acaoTipo].config()), ...((acao?.config as object) ?? {}), tipo: acaoTipo },
    comprimir: por("comprimir") ? ({ ...BLOCOS.comprimir.config(), ...(por("comprimir")!.config as object) } as ComprimirCfg) : null,
    aprovacao: { ...(BLOCOS.aprovacao.config() as AprovacaoCfg), ...((por("aprovacao")?.config as object) ?? {}) },
    publicar: pub ? ({ ...(BLOCOS.publicar.config() as PublicarCfg), ...(pub.config as object) } as PublicarCfg) : null,
    problemas,
  };
}
