import "server-only";
import { askAgentText } from "@/lib/agents";

/** Decisões de IA da esteira, feitas pelo Luiz (criativo) do Hermes. Sempre devolve JSON. */
export type Segmento = { ini: number; fim: number; t: string };

function extrairJson<T>(txt: string): T {
  const limpo = txt.replace(/```(?:json)?/gi, "").trim();
  const i = limpo.indexOf("{");
  const f = limpo.lastIndexOf("}");
  if (i < 0 || f < i) {
    const dito = limpo.replace(/\s+/g, " ").slice(0, 180);
    const limite = /limit|quota|rate|usage|cota|limite|exceed|too many|429/i.test(limpo);
    throw new Error(limite
      ? `A IA (assinatura do ChatGPT usada pelo Hermes) parece ter atingido o limite de uso. Resposta dela: "${dito}"`
      : `A IA não devolveu a resposta no formato esperado.${dito ? ` Resposta dela: "${dito}"` : " Ela respondeu vazio."}`);
  }
  return JSON.parse(limpo.slice(i, f + 1)) as T;
}

const fmt = (s: Segmento[], max = 60000) => {
  let out = "";
  for (const x of s) {
    const linha = `[${x.ini.toFixed(1)}-${x.fim.toFixed(1)}] ${x.t.trim()}\n`;
    if (out.length + linha.length > max) break;
    out += linha;
  }
  return out;
};

async function perguntar<T>(tarefa: string, prompt: string): Promise<T> {
  const sessao = `esteira-${tarefa}-${Date.now()}`;
  const txt = await askAgentText("criativo", prompt, sessao, 140_000);
  try {
    return extrairJson<T>(txt);
  } catch {
    const de_novo = await askAgentText("criativo", `${prompt}\n\nIMPORTANTE: responda SOMENTE com o JSON válido, sem texto antes ou depois.`, `${sessao}-2`, 140_000);
    return extrairJson<T>(de_novo);
  }
}

const CABECALHO = (empresa: string) =>
  `[Tarefa automática da esteira de vídeos do Farol PIER7 — empresa: ${empresa}. Vídeos curtos verticais para Reels/TikTok/Shorts. ` +
  `Conteúdo jurídico/patrimonial: nunca prometa resultado, nunca invente fatos.]\n`;

export async function escolherCortes(d: { empresa: string; titulo: string; segmentos: Segmento[]; duracao: number; quantidade?: number; duracaoMax?: number }) {
  const qtd = Math.max(1, Math.min(10, Number(d.quantidade) || 6));
  const max = Math.max(15, Math.min(90, Number(d.duracaoMax) || 90));
  const min = Math.min(30, Math.max(10, Math.round(max / 2)));
  return perguntar<{ cortes: { inicio: number; fim: number; titulo: string; motivo?: string }[] }>(
    "cortes",
    CABECALHO(d.empresa) +
      `Este é um vídeo longo (${Math.round(d.duracao / 60)} min) com o tema "${d.titulo}". Transcrição com tempos em segundos:\n${fmt(d.segmentos)}\n` +
      `Escolha até ${qtd} trechos que funcionem SOZINHOS como vídeos curtos de ${min} a ${max} segundos (nunca mais de ${max}s): começo com gancho forte (frase que prende nos 3 primeiros segundos), ` +
      `ideia completa, final fechado (não corte no meio da frase). Use os tempos exatos dos segmentos. Não sobreponha trechos.\n` +
      `Responda só com JSON: {"cortes":[{"inicio":12.3,"fim":71.0,"titulo":"título curto e chamativo","motivo":"por que funciona"}]}`,
  );
}

export type Plano = {
  titulo_capa: string;
  legenda: string;
  /** Legenda escrita para cada rede (cada uma premia uma coisa diferente). */
  legendas?: Partial<Record<"instagram" | "tiktok" | "youtube" | "facebook", string>>;
  destaques: { inicio: number; fim: number }[];
  broll: { inicio: number; fim: number; tipo: "pexels" | "ia" | "texto"; busca?: string; texto?: string; motivo?: string }[];
  so_fala_a_partir_de?: number | null;
};

export async function planejar(d: { empresa: string; fluxo: string; titulo: string; segmentos: Segmento[]; duracao: number; ajuste?: string | null; problemas?: string[] }) {
  const especifico =
    d.fluxo === "noticias"
      ? `É um vídeo de NOTÍCIA: a pessoa da empresa fala para a câmera. Planeje IMAGENS DE APOIO (b-roll) em 3 a 8 momentos-chave, cada uma de 2 a 5 s, nunca no gancho inicial. ` +
        `Para cada uma escolha o melhor tipo: "pexels" (foto de banco gratuita; dê "busca" em INGLÊS, 2-4 palavras), "ia" (ilustração gerada; dê "busca" como descrição em inglês) ` +
        `ou "texto" (cartela com número/dado/manchete curto citado na fala; dê "texto" até 8 palavras). Explique o "motivo".`
      : d.fluxo === "react"
        ? `É um REACT: a transcrição é da pessoa reagindo a um vídeo viral. Indique em "so_fala_a_partir_de" o segundo em que ela termina de reagir e passa a só comentar/explicar ` +
          `(a partir daí a câmera dela ocupa a tela toda). Se ela reagir até o fim, use null. "broll" deve ser [].`
        : `É um CORTE de live/palestra. "broll" deve ser [].`;
  return perguntar<Plano>(
    "plano",
    CABECALHO(d.empresa) +
      `Tema: "${d.titulo}". Duração: ${d.duracao.toFixed(1)} s. Transcrição com tempos:\n${fmt(d.segmentos, 30000)}\n${especifico}\n` +
      `Marque também 1 a 4 "destaques" (frases mais fortes, 1-3 s) para dar zoom. Crie "titulo_capa" (até 6 palavras, chamativo) e "legenda" do post ` +
      `(gancho na 1ª linha, 2-4 linhas, CTA, 3-5 hashtags do nicho).` +
      (d.ajuste ? `\nPEDIDO DE AJUSTE DO TANAKA (prioridade máxima): ${d.ajuste}` : "") +
      (d.problemas?.length ? `\nProblemas apontados na revisão anterior, corrija: ${d.problemas.join("; ")}` : "") +
      `\nResponda só com JSON: {"titulo_capa":"","legenda":"","destaques":[{"inicio":0,"fim":0}],"broll":[{"inicio":0,"fim":0,"tipo":"pexels","busca":"","texto":"","motivo":""}],"so_fala_a_partir_de":null}`,
  );
}

export async function revisar(d: { empresa: string; fluxo: string; titulo: string; duracao: number; segmentos: Segmento[]; plano: Plano; checagens: Record<string, unknown> }) {
  return perguntar<{ nota: number; problemas: string[]; resumo: string; gancho?: { nota: number; motivo: string; sugestao?: string }; final?: { nota: number; motivo: string } }>(
    "revisao",
    CABECALHO(d.empresa) +
      `Revise o vídeo final antes de ir para aprovação humana. Fluxo: ${d.fluxo}. Tema: "${d.titulo}". Duração final: ${d.duracao.toFixed(1)} s.\n` +
      `Transcrição do vídeo final:\n${fmt(d.segmentos, 15000)}\nPlano usado: ${JSON.stringify(d.plano).slice(0, 4000)}\nChecagens automáticas: ${JSON.stringify(d.checagens)}\n` +
      `Critérios: gancho forte nos 3 primeiros segundos; não começa nem termina no meio da frase; duração adequada (15-90 s); imagens de apoio coerentes com a fala; ` +
      `legenda do post adequada e sem promessas; nada que exponha a empresa. Dê nota de 0 a 10 (7+ = pronto para aprovação).\n` +
      `Avalie À PARTE o GANCHO (só o que é dito e mostrado nos 3 primeiros segundos): nota de 0 a 10 para a chance de a pessoa parar de rolar ` +
      `(10 = promessa clara, curiosidade ou conflito já na 1ª frase; 5 = começa com contexto ou cumprimento; 0 = silêncio/enrolação), o "motivo" em 1 frase ` +
      `e uma "sugestao" de 1ª frase mais forte usando só o que está no vídeo. Avalie também o FINAL: nota de 0 a 10 (fecha a ideia, dá motivo para enviar/comentar ou emenda bem com o começo em loop) e o "motivo".\n` +
      `Responda só com JSON: {"nota":8,"problemas":["..."],"resumo":"uma frase","gancho":{"nota":7,"motivo":"","sugestao":""},"final":{"nota":7,"motivo":""}}`,
  );
}

export type OpcaoCapa = { titulo: string; tempo: number; layout: "caixa" | "faixa" | "grande" | "degrade"; posicao: "topo" | "meio" | "baixo"; motivo?: string };

/** 3 ideias diferentes de capa (título curto + momento do vídeo + layout) para o Tanaka escolher. */
export async function opcoesCapa(d: { empresa: string; titulo: string; legenda: string; duracao: number; destaques: { inicio: number; fim: number }[]; atual?: string; pedido?: string }) {
  const r = await perguntar<{ opcoes: OpcaoCapa[] }>(
    "capa",
    CABECALHO(d.empresa) +
      `Crie 3 opções BEM DIFERENTES de capa para um vídeo vertical de ${d.duracao.toFixed(1)} s. Tema: "${d.titulo}". Legenda do post: "${d.legenda.slice(0, 600)}".` +
      (d.atual ? ` Título da capa atual (evite repetir): "${d.atual}".` : "") +
      (d.destaques.length ? ` Momentos fortes do vídeo (s): ${d.destaques.map((x) => `${x.inicio.toFixed(1)}-${x.fim.toFixed(1)}`).join(", ")}.` : "") +
      (d.pedido ? `\nPEDIDO DO TANAKA (prioridade): ${d.pedido}` : "") +
      `\nCada opção: "titulo" (até 6 palavras, chamativo, sem prometer resultado), "tempo" (segundo do vídeo para o fundo, entre 0.5 e ${Math.max(0.5, d.duracao - 0.5).toFixed(1)}), ` +
      `"layout" (um de: caixa = texto em caixas coloridas; faixa = faixa sólida atravessando a tela; grande = texto enorme com contorno; degrade = texto sobre degradê escuro), ` +
      `"posicao" (topo, meio ou baixo — evite cobrir o rosto) e "motivo" (1 frase). Use layouts diferentes entre as opções.` +
      `\nResponda só com JSON: {"opcoes":[{"titulo":"","tempo":1.0,"layout":"caixa","posicao":"topo","motivo":""}]}`,
  );
  const lays = ["caixa", "faixa", "grande", "degrade"];
  return (r.opcoes ?? []).slice(0, 3).map((o) => ({
    titulo: String(o.titulo ?? "").slice(0, 80),
    tempo: Math.max(0, Math.min(d.duracao, Number(o.tempo) || 1)),
    layout: (lays.includes(o.layout) ? o.layout : "caixa") as OpcaoCapa["layout"],
    posicao: (["topo", "meio", "baixo"].includes(o.posicao) ? o.posicao : "topo") as OpcaoCapa["posicao"],
    motivo: o.motivo ? String(o.motivo).slice(0, 200) : undefined,
  }));
}

/** Legenda para cada rede, a partir da legenda geral. Pedido separado e curto: se falhar, o vídeo segue só com a geral. */
export async function legendasPorRede(d: { empresa: string; titulo: string; legenda: string; segmentos: Segmento[] }) {
  const txt = await askAgentText(
    "criativo",
    CABECALHO(d.empresa) +
      `Reescreva a legenda de um vídeo curto para cada rede, com o MESMO conteúdo e sem inventar fatos. Tema: "${d.titulo}".\n` +
      `Legenda base: """${d.legenda.slice(0, 1500)}"""\nResumo da fala: ${fmt(d.segmentos, 3000)}\n` +
      `"instagram": 1ª linha que dê vontade de enviar para alguém, 2-4 linhas, CTA de enviar/salvar, 3-5 hashtags. ` +
      `"tiktok": curta; a expressão que a pessoa digitaria na busca logo nos primeiros 50 caracteres; 2-3 hashtags. ` +
      `"youtube": 1ª frase com a palavra-chave de busca do tema, 1-2 frases de contexto, 2-3 hashtags. ` +
      `"facebook": tom de conversa, 2-3 linhas, termina com uma pergunta para comentar, no máximo 2 hashtags.\n` +
      `Responda SOMENTE com JSON válido: {"instagram":"","tiktok":"","youtube":"","facebook":""}`,
    `esteira-legendas-${Date.now()}`,
    70_000,
  );
  const j = extrairJson<Record<string, unknown>>(txt);
  const out: NonNullable<Plano["legendas"]> = {};
  for (const r of ["instagram", "tiktok", "youtube", "facebook"] as const) if (typeof j[r] === "string" && (j[r] as string).trim()) out[r] = (j[r] as string).trim().slice(0, 2200);
  return out;
}
