import "server-only";

/** Agentes do Hermes: id usado na plataforma → perfil no Hermes e variável da chave */
export const AGENTS = {
  ceo: { profile: "default", keyVar: "HERMES_KEY_DEFAULT", name: "Bruno" },
  trafego: { profile: "trafego", keyVar: "HERMES_KEY_TRAFEGO", name: "Eric" },
  criativo: { profile: "criativo", keyVar: "HERMES_KEY_CRIATIVO", name: "Luiz" },
  social: { profile: "social", keyVar: "HERMES_KEY_SOCIAL", name: "Anderson" },
  sdr: { profile: "sdr", keyVar: "HERMES_KEY_SDR", name: "Isabela" },
  agenda: { profile: "agenda", keyVar: "HERMES_KEY_AGENDA", name: "Letícia" },
} as const;
export type AgentId = keyof typeof AGENTS;
export const isAgentId = (v: unknown): v is AgentId => typeof v === "string" && v in AGENTS;

/** Vozes neurais (Edge). Só há 1 voz masculina pt-BR: as outras variam tom e ritmo. */
/** Vozes Google Chirp 3 HD (pt-BR), uma por agente */
export const GOOGLE_VOICES: Record<AgentId, string> = {
  ceo: "pt-BR-Chirp3-HD-Charon",
  trafego: "pt-BR-Chirp3-HD-Puck",
  criativo: "pt-BR-Chirp3-HD-Fenrir",
  social: "pt-BR-Chirp3-HD-Orus",
  sdr: "pt-BR-Chirp3-HD-Aoede",
  agenda: "pt-BR-Chirp3-HD-Kore",
};

export const VOICES: Record<AgentId, { voice: string; pitch?: string; rate?: string }> = {
  ceo: { voice: "pt-BR-AntonioNeural", rate: "+4%" },
  trafego: { voice: "pt-BR-AntonioNeural", pitch: "+6Hz", rate: "+10%" },
  criativo: { voice: "pt-BR-AntonioNeural", pitch: "-6Hz", rate: "+0%" },
  social: { voice: "pt-BR-AntonioNeural", pitch: "+12Hz", rate: "+12%" },
  sdr: { voice: "pt-BR-FranciscaNeural", rate: "+6%" },
  agenda: { voice: "pt-BR-ThalitaMultilingualNeural", rate: "+4%" },
};

const VOICE_RULES =
  "[Conversa por VOZ no escritório virtual da plataforma Farol PIER7 (conselho de agentes). Responda como numa conversa falada: " +
  "no máximo 3 frases curtas, sem markdown, sem listas, sem emojis, sem links. " +
  "Junto desta mensagem vem o RELATÓRIO ATUAL da plataforma: use esses números para responder NA HORA, sem chamar ferramentas para buscar dados. " +
  "Se o Tanaka pedir relatório, resumo ou números, fale o resumo aqui mesmo, por voz. " +
  "Só mande algo pelo WhatsApp se ele pedir explicitamente para mandar no WhatsApp. Nunca diga que o acesso foi bloqueado: você já tem o relatório.]";

export class AgentError extends Error {}

export async function askAgent(agent: AgentId, text: string, sessionId: string, context?: string) {
  const base = process.env.HERMES_API_URL?.replace(/\/$/, "");
  const key = process.env[AGENTS[agent].keyVar];
  if (!base || !key) throw new AgentError(`Conexão com o agente não configurada (HERMES_API_URL / ${AGENTS[agent].keyVar} na Vercel).`);
  const content = `${VOICE_RULES}${context ? `\n[Contexto: ${context}]` : ""}\n\nTanaka: ${text}`;
  const res = await fetch(`${base}/p/${AGENTS[agent].profile}/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "X-Hermes-Session-Id": sessionId,
    },
    body: JSON.stringify({ model: "hermes-agent", messages: [{ role: "user", content }], stream: false }),
    cache: "no-store",
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) throw new AgentError(`O agente respondeu ${res.status}.`);
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const reply = j.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new AgentError("O agente não respondeu.");
  // Garante texto limpo para a voz
  return reply.replace(/[*_`#>]/g, "").replace(/\n{2,}/g, "\n").slice(0, 1200);
}

/** Versão em streaming: devolve o texto aos pedaços, conforme o modelo escreve */
export async function askAgentStream(agent: AgentId, text: string, sessionId: string, context?: string): Promise<ReadableStream<Uint8Array>> {
  const base = process.env.HERMES_API_URL?.replace(/\/$/, "");
  const key = process.env[AGENTS[agent].keyVar];
  if (!base || !key) throw new AgentError(`Conexão com o agente não configurada (HERMES_API_URL / ${AGENTS[agent].keyVar} na Vercel).`);
  const content = `${VOICE_RULES}${context ? `\n[Contexto: ${context}]` : ""}\n\nTanaka: ${text}`;
  const res = await fetch(`${base}/p/${AGENTS[agent].profile}/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "X-Hermes-Session-Id": sessionId,
    },
    body: JSON.stringify({ model: "hermes-agent", messages: [{ role: "user", content }], stream: true }),
    cache: "no-store",
    signal: AbortSignal.timeout(58_000),
  });
  if (!res.ok || !res.body) throw new AgentError(`O agente respondeu ${res.status}.`);
  const enc = new TextEncoder();
  // Servidor não fez streaming: manda a resposta inteira de uma vez
  if (!(res.headers.get("content-type") ?? "").includes("event-stream")) {
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const reply = j.choices?.[0]?.message?.content?.trim() ?? "";
    return new ReadableStream({
      start(c) {
        c.enqueue(enc.encode(reply));
        c.close();
      },
    });
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  return new ReadableStream({
    async pull(c) {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) {
          c.close();
          return;
        }
        buf += dec.decode(value, { stream: true });
        let out = "";
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") continue;
          try {
            const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
            out += j.choices?.[0]?.delta?.content ?? "";
          } catch {
            /* linha parcial ou evento sem texto */
          }
        }
        if (out) {
          c.enqueue(enc.encode(out));
          return;
        }
      }
    },
    cancel() {
      void reader.cancel();
    },
  });
}

/** Pergunta de TEXTO (sem regras de voz), para tarefas como legendas. */
export async function askAgentText(agent: AgentId, text: string, sessionId: string, timeoutMs = 55_000) {
  const base = process.env.HERMES_API_URL?.replace(/\/$/, "");
  const key = process.env[AGENTS[agent].keyVar];
  if (!base || !key) throw new AgentError(`Conexão com o agente não configurada (HERMES_API_URL / ${AGENTS[agent].keyVar} na Vercel).`);
  const res = await fetch(`${base}/p/${AGENTS[agent].profile}/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Hermes-Session-Id": sessionId },
    body: JSON.stringify({ model: "hermes-agent", messages: [{ role: "user", content: text }], stream: false }),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new AgentError(`O agente respondeu ${res.status}.`);
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const reply = j.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new AgentError("O agente não respondeu.");
  return reply;
}
