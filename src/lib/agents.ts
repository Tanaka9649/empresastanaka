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
export const VOICES: Record<AgentId, { voice: string; pitch?: string; rate?: string }> = {
  ceo: { voice: "pt-BR-AntonioNeural" },
  trafego: { voice: "pt-BR-AntonioNeural", pitch: "+12%", rate: "+8%" },
  criativo: { voice: "pt-BR-AntonioNeural", pitch: "-12%", rate: "-3%" },
  social: { voice: "pt-BR-AntonioNeural", pitch: "+24%", rate: "+12%" },
  sdr: { voice: "pt-BR-FranciscaNeural" },
  agenda: { voice: "pt-BR-ThalitaMultilingualNeural" },
};

const VOICE_RULES =
  "[Conversa por VOZ no escritório virtual da plataforma Tanaka Metrics Control. Responda como numa conversa falada: no máximo 3 frases curtas, " +
  "sem markdown, sem listas, sem emojis, sem links, números por extenso quando curtos. Se precisar fazer um trabalho longo, diga que vai fazer e entregue pelo WhatsApp do Tanaka, como de costume.]";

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
