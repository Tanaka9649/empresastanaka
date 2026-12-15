import "server-only";

/** API da Vizard (só publicação). Chave em VIZARD_API_KEY. */
const BASE = "https://elb-api.vizard.ai/hvizard-server-front/open-api/v1";
export class VizardError extends Error {}

function key() {
  const k = process.env.VIZARD_API_KEY?.trim();
  if (!k) throw new VizardError("Vizard não configurada: falta VIZARD_API_KEY na Vercel.");
  return k;
}

export type ContaVizard = { id: string; platform: string; username?: string; page?: string; status?: string; expiresAt?: number };

export async function contasVizard(): Promise<ContaVizard[]> {
  const r = await fetch(`${BASE}/project/social-accounts`, { headers: { VIZARDAI_API_KEY: key() }, cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { accounts?: ContaVizard[]; code?: number; errMsg?: string };
  if (!r.ok || !j.accounts) throw new VizardError(`Vizard: ${j.errMsg ?? `erro ${r.status}`}`);
  return j.accounts.map((a) => ({ ...a, id: String(a.id) }));
}

const ERROS: Record<number, string> = {
  [-1000]: "parâmetros inválidos",
  4001: "chave da API inválida",
  4004: "recurso exige plano superior",
  4006: "parâmetro ilegal",
  4011: "conta social inválida (reconecte na Vizard)",
  4012: "esse vídeo já está agendado nessa conta",
  4013: "limite de 30 agendamentos da Vizard atingido",
};

/** Publica agora (o Farol só chama no horário aprovado, então não gasta o limite de agendamentos). */
export async function publicarVizard(d: { videoUrl: string; socialAccountId: string; post: string; title?: string }) {
  const r = await fetch(`${BASE}/project/publish-video`, {
    method: "POST",
    headers: { VIZARDAI_API_KEY: key(), "Content-Type": "application/json" },
    body: JSON.stringify({ videoUrl: d.videoUrl, socialAccountId: d.socialAccountId, post: d.post, title: d.title ?? "" }),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as { code?: number; errMsg?: string };
  if (j.code !== 2000) throw new VizardError(ERROS[j.code ?? 0] ?? j.errMsg ?? `erro ${r.status}`);
}
