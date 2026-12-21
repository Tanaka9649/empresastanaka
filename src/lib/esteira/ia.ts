import "server-only";
import { sql } from "drizzle-orm";
import { askAgentText } from "@/lib/agents";
import { getDb } from "@/lib/db";

/** Decisões de IA da esteira. Com GEMINI_API_KEY na Vercel, o Estúdio usa o Gemini (nível gratuito) e não gasta a assinatura
 *  do ChatGPT; sem a chave (ou com ESTUDIO_IA=chatgpt), usa o Luiz (criativo) do Hermes. Sempre devolve JSON. */
export type Segmento = { ini: number; fim: number; t: string };

function extrairJson<T>(txt: string): T {
  const limpo = txt.replace(/```(?:json)?/gi, "").trim();
  const i = limpo.indexOf("{");
  const f = limpo.lastIndexOf("}");
  if (i < 0 || f < i) {
    const dito = limpo.replace(/\s+/g, " ").slice(0, 180);
    const limite = /limit|quota|rate|usage|cota|limite|exceed|too many|429/i.test(limpo);
    throw new Error(limite
      ? `A IA (${usaGemini() ? "Gemini" : "assinatura do ChatGPT usada pelo Hermes"}) parece ter atingido o limite de uso. Resposta dela: "${dito}"`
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

/* ---------- provedor de IA ---------- */

export const usaGemini = () => !!process.env.GEMINI_API_KEY?.trim() && (process.env.ESTUDIO_IA ?? "gemini").toLowerCase() !== "chatgpt";

/** "forte" = decisões que pesam no vídeo (cortes, plano); "leve" = volume (revisão, legendas, capa, títulos). */
type Nivel = "forte" | "leve";
const NIVEL: Record<string, Nivel> = { cortes: "forte", plano: "forte" };
const GEM = "https://generativelanguage.googleapis.com/v1beta";
const modeloCfg = (n: Nivel) => (n === "forte" ? process.env.GEMINI_MODELO_FORTE?.trim() || "gemini-flash-latest" : process.env.GEMINI_MODELO_LEVE?.trim() || "gemini-flash-lite-latest");
const achados: Partial<Record<Nivel, string>> = {};

class ErroGemini extends Error { constructor(public status: number, msg: string) { super(msg); } }

/** Se o nome configurado não existir na conta, procura na lista da API o Flash (ou Flash Lite) mais novo. */
async function descobrirModelo(n: Nivel, chave: string) {
  const r = await fetch(`${GEM}/models?pageSize=200`, { headers: { "x-goog-api-key": chave }, cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const nomes = (j.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((x) => /^gemini-/.test(x) && /flash/.test(x) && !/image|tts|audio|live|embed|native|robot|computer/.test(x))
    .filter((x) => (n === "leve" ? /lite/.test(x) : !/lite/.test(x)));
  const versao = (x: string) => Number(x.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  nomes.sort((a, b) => versao(b) - versao(a) || Number(/preview|exp/.test(a)) - Number(/preview|exp/.test(b)) || a.length - b.length);
  return nomes[0] ?? null;
}

async function chamarGemini(modelo: string, prompt: string, chave: string, ms: number) {
  const r = await fetch(`${GEM}/models/${modelo}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.6 } }),
    signal: AbortSignal.timeout(ms),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string } };
  if (!r.ok) throw new ErroGemini(r.status, j.error?.message?.slice(0, 200) ?? `HTTP ${r.status}`);
  return (j.candidates?.[0]?.content?.parts ?? []).map((x) => x.text ?? "").join("");
}

let tabelaUso = false;
async function contar(tarefa: string, modelo: string, ok: boolean) {
  try {
    const db = getDb();
    if (!tabelaUso) {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS esteira_ia_uso (dia date NOT NULL, modelo text NOT NULL, tarefa text NOT NULL, pedidos int NOT NULL DEFAULT 0, recusados int NOT NULL DEFAULT 0, PRIMARY KEY (dia, modelo, tarefa))`);
      tabelaUso = true;
    }
    await db.execute(sql`INSERT INTO esteira_ia_uso (dia, modelo, tarefa, pedidos, recusados) VALUES ((now() AT TIME ZONE 'America/Los_Angeles')::date, ${modelo}, ${tarefa}, ${ok ? 1 : 0}, ${ok ? 0 : 1})
      ON CONFLICT (dia, modelo, tarefa) DO UPDATE SET pedidos = esteira_ia_uso.pedidos + EXCLUDED.pedidos, recusados = esteira_ia_uso.recusados + EXCLUDED.recusados`);
  } catch { /* contador é só informativo */ }
}

/** Uso de hoje (o dia do Gemini vira à meia-noite do horário do Pacífico). */
export async function usoIA() {
  if (!usaGemini()) return { provedor: "chatgpt" as const, modelos: [] as { modelo: string; pedidos: number; recusados: number }[] };
  const r = await getDb().execute(sql`SELECT modelo, sum(pedidos)::int AS pedidos, sum(recusados)::int AS recusados FROM esteira_ia_uso
    WHERE dia = (now() AT TIME ZONE 'America/Los_Angeles')::date GROUP BY modelo ORDER BY modelo`).catch(() => ({ rows: [] }));
  return { provedor: "gemini" as const, modelos: ((r as { rows?: unknown[] }).rows ?? []) as { modelo: string; pedidos: number; recusados: number }[] };
}

async function gemini(tarefa: string, prompt: string, ms: number): Promise<string> {
  const chave = process.env.GEMINI_API_KEY!.trim();
  const nivel: Nivel = NIVEL[tarefa] ?? "leve";
  // ordem: o nível da tarefa; se o limite do dia do forte acabou, cai para o leve
  const niveis: Nivel[] = nivel === "forte" ? ["forte", "leve"] : ["leve"];
  let ultimo: Error | null = null;
  for (const n of niveis) {
    let modelo = achados[n] ?? modeloCfg(n);
    for (let t = 0; t < 2; t++) {
      try {
        const txt = await chamarGemini(modelo, prompt, chave, ms);
        void contar(tarefa, modelo, true);
        return txt;
      } catch (e) {
        ultimo = e as Error;
        const st = e instanceof ErroGemini ? e.status : 0;
        if (st === 404 || st === 400) {
          const outro = await descobrirModelo(n, chave).catch(() => null);
          if (outro && outro !== modelo) { achados[n] = modelo = outro; continue; }
        }
        if (st === 429) void contar(tarefa, modelo, false);
        if (st === 503 || st === 500) { await new Promise((r) => setTimeout(r, 4000)); continue; }
        break;
      }
    }
  }
  const st = ultimo instanceof ErroGemini ? ultimo.status : 0;
  if (st === 429) throw new Error("O limite gratuito de hoje do Gemini acabou. O vídeo não foi editado; clique em \"Tentar de novo\" amanhã (o limite volta por volta das 5h de Brasília).");
  if (st === 401 || st === 403) throw new Error(`A chave do Gemini na Vercel (GEMINI_API_KEY) foi recusada: ${ultimo?.message ?? ""}`);
  throw new Error(`Gemini não respondeu: ${ultimo?.message ?? "erro desconhecido"}`);
}

async function texto(tarefa: string, prompt: string, ms = 140_000, sufixo = ""): Promise<string> {
  if (usaGemini()) return gemini(tarefa, prompt, ms);
  return askAgentText("criativo", prompt, `esteira-${tarefa}-${Date.now()}${sufixo}`, ms);
}

async function perguntar<T>(tarefa: string, prompt: string): Promise<T> {
  const txt = await texto(tarefa, prompt);
  try {
    return extrairJson<T>(txt);
  } catch {
    const de_novo = await texto(tarefa, `${prompt}\n\nIMPORTANTE: responda SOMENTE com o JSON válido, sem texto antes ou depois.`, 140_000, "-2");
    return extrairJson<T>(de_novo);
  }
}

/** A IA às vezes deixa recado para a equipe dentro da legenda ("[Nota interna — …]"): isso nunca pode ir para o post. */
const semNotaInterna = (t: string) => t.replace(/\[\s*nota interna[^\]]*\]/gi, "").replace(/\n{3,}/g, "\n\n").trim();

const CABECALHO = (empresa: string) =>
  `[Tarefa automática da esteira de vídeos do Farol PIER7 — empresa: ${empresa}. Vídeos curtos verticais para Reels/TikTok/Shorts. ` +
  `Conteúdo jurídico/patrimonial: nunca prometa resultado, nunca invente fatos.]\n`;

export async function escolherCortes(d: { empresa: string; titulo: string; segmentos: Segmento[]; duracao: number; quantidade?: number; duracaoMax?: number; maximo?: boolean }) {
  const qtd = Math.max(1, Math.min(12, Number(d.quantidade) || 6));
  const max = Math.max(15, Math.min(90, Number(d.duracaoMax) || 90));
  const min = Math.min(30, Math.max(10, Math.round(max / 2)));
  return perguntar<{ cortes: { inicio: number; fim: number; titulo: string; motivo?: string; nota?: number }[] }>(
    "cortes",
    CABECALHO(d.empresa) +
      `Este é um vídeo longo (${Math.round(d.duracao / 60)} min) com o tema "${d.titulo}". Transcrição com tempos em segundos:\n${fmt(d.segmentos)}\n` +
      `Escolha ${d.maximo ? `TODOS os trechos realmente bons (no máximo ${qtd}; se só houver 2 bons, devolva 2)` : `até ${qtd} trechos`} que funcionem SOZINHOS como vídeos curtos de ${min} a ${max} segundos (nunca mais de ${max}s): começo com gancho forte (frase que prende nos 3 primeiros segundos), ` +
      `ideia completa, final fechado (não corte no meio da frase). Use os tempos exatos dos segmentos. Não sobreponha trechos.\n` +
      `Dê a cada trecho uma "nota" de 0 a 10 pela força como vídeo curto (gancho + ideia completa).\n` +
      `Responda só com JSON: {"cortes":[{"inicio":12.3,"fim":71.0,"titulo":"título curto e chamativo","motivo":"por que funciona","nota":8}]}`,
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
  const plano = await perguntar<Plano>(
    "plano",
    CABECALHO(d.empresa) +
      `Tema: "${d.titulo}". Duração: ${d.duracao.toFixed(1)} s. Transcrição com tempos:\n${fmt(d.segmentos, 30000)}\n${especifico}\n` +
      `Marque também 1 a 4 "destaques" (frases mais fortes, 1-3 s) para dar zoom. Crie "titulo_capa" (até 6 palavras, chamativo) e "legenda" do post ` +
      `(gancho na 1ª linha, 2-4 linhas, CTA, 3-5 hashtags do nicho). A legenda é o texto que vai ser PUBLICADO: nunca escreva nela recado, nota interna ou aviso para a equipe.` +
      (d.ajuste ? `\nPEDIDO DE AJUSTE DO TANAKA (prioridade máxima): ${d.ajuste}` : "") +
      (d.problemas?.length ? `\nProblemas apontados na revisão anterior, corrija: ${d.problemas.join("; ")}` : "") +
      `\nResponda só com JSON: {"titulo_capa":"","legenda":"","destaques":[{"inicio":0,"fim":0}],"broll":[{"inicio":0,"fim":0,"tipo":"pexels","busca":"","texto":"","motivo":""}],"so_fala_a_partir_de":null}`,
  );
  if (typeof plano.legenda === "string") plano.legenda = semNotaInterna(plano.legenda);
  return plano;
}

export async function revisar(d: { empresa: string; fluxo: string; titulo: string; duracao: number; segmentos: Segmento[]; plano: Plano; checagens: Record<string, unknown> }) {
  return perguntar<{ nota: number; problemas: string[]; resumo: string; refazer?: boolean; gancho?: { nota: number; motivo: string; sugestao?: string }; final?: { nota: number; motivo: string } }>(
    "revisao",
    CABECALHO(d.empresa) +
      `Revise o vídeo final antes de ir para aprovação humana. Fluxo: ${d.fluxo}. Tema: "${d.titulo}". Duração final: ${d.duracao.toFixed(1)} s.\n` +
      `Transcrição do vídeo final:\n${fmt(d.segmentos, 15000)}\nPlano usado: ${JSON.stringify(d.plano).slice(0, 4000)}\nChecagens automáticas: ${JSON.stringify(d.checagens)}\n` +
      `Critérios: gancho forte nos 3 primeiros segundos; não começa nem termina no meio da frase; duração adequada (15-90 s); imagens de apoio coerentes com a fala; ` +
      `legenda do post adequada e sem promessas; nada que exponha a empresa. Dê nota de 0 a 10 (7+ = pronto para aprovação).\n` +
      `Avalie À PARTE o GANCHO (só o que é dito e mostrado nos 3 primeiros segundos): nota de 0 a 10 para a chance de a pessoa parar de rolar ` +
      `(10 = promessa clara, curiosidade ou conflito já na 1ª frase; 5 = começa com contexto ou cumprimento; 0 = silêncio/enrolação), o "motivo" em 1 frase ` +
      `e uma "sugestao" de 1ª frase mais forte usando só o que está no vídeo. Avalie também o FINAL: nota de 0 a 10 (fecha a ideia, dá motivo para enviar/comentar ou emenda bem com o começo em loop) e o "motivo".\n` +
      `Diga em "refazer" se EDITAR DE NOVO resolve os problemas: true só quando o defeito é de edição (legenda do post, destaque/zoom, imagem de apoio, título); ` +
      `false quando o problema está no que foi DITO ou gravado (informação incompleta ou arriscada na fala, corte que começa/termina mal, áudio), porque reeditar não muda a fala.\n` +
      `Responda só com JSON: {"nota":8,"problemas":["..."],"resumo":"uma frase","refazer":false,"gancho":{"nota":7,"motivo":"","sugestao":""},"final":{"nota":7,"motivo":""}}`,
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
  const txt = await texto(
    "legendas",
    CABECALHO(d.empresa) +
      `Reescreva a legenda de um vídeo curto para cada rede, com o MESMO conteúdo e sem inventar fatos. Tema: "${d.titulo}".\n` +
      `Legenda base: """${d.legenda.slice(0, 1500)}"""\nResumo da fala: ${fmt(d.segmentos, 3000)}\n` +
      `"instagram": 1ª linha que dê vontade de enviar para alguém, 2-4 linhas, CTA de enviar/salvar, 3-5 hashtags. ` +
      `"tiktok": curta; a expressão que a pessoa digitaria na busca logo nos primeiros 50 caracteres; 2-3 hashtags. ` +
      `"youtube": 1ª frase com a palavra-chave de busca do tema, 1-2 frases de contexto, 2-3 hashtags. ` +
      `"facebook": tom de conversa, 2-3 linhas, termina com uma pergunta para comentar, no máximo 2 hashtags.\n` +
      `Responda SOMENTE com JSON válido: {"instagram":"","tiktok":"","youtube":"","facebook":""}`,
    70_000,
  );
  const j = extrairJson<Record<string, unknown>>(txt);
  const out: NonNullable<Plano["legendas"]> = {};
  for (const r of ["instagram", "tiktok", "youtube", "facebook"] as const) if (typeof j[r] === "string" && (j[r] as string).trim()) out[r] = semNotaInterna(j[r] as string).slice(0, 2200);
  return out;
}


/** N títulos diferentes para o mesmo vídeo (teste de variações): um pedido só para todas as versões. */
export async function variarTitulos(d: { empresa: string; titulo: string; atual: string; segmentos: Segmento[]; quantidade: number }) {
  const n = Math.max(1, Math.min(10, Math.round(d.quantidade)));
  const r = await perguntar<{ titulos: string[] }>(
    "titulos",
    CABECALHO(d.empresa) +
      `Crie ${n} títulos BEM DIFERENTES entre si para o MESMO vídeo curto (o título aparece grande na tela nos primeiros segundos e na capa). Tema: "${d.titulo}". ` +
      `Título já usado (não repita nem parafraseie): "${d.atual}".\nFala do vídeo:\n${fmt(d.segmentos, 6000)}\n` +
      `Cada título: até 6 palavras, usando só o que é dito no vídeo. Varie o ângulo: pergunta, número, erro comum, consequência, contraste, curiosidade.\n` +
      `Responda só com JSON: {"titulos":["",""]}`,
  );
  const vistos = new Set<string>([d.atual.trim().toLowerCase()]);
  const out: string[] = [];
  for (const t of r.titulos ?? []) {
    const x = String(t ?? "").trim().slice(0, 60);
    if (x && !vistos.has(x.toLowerCase())) { vistos.add(x.toLowerCase()); out.push(x); }
  }
  return out.slice(0, n);
}
