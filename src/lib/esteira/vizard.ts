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

/** A Vizard não usa sempre o mesmo campo para o nome da conta: procura qualquer texto com cara de nome (também um nível abaixo). */
function acharNome(a: Record<string, unknown>): string | undefined {
  const chave = /(user|nick|name|handle|title|login|screen|profile)/i;
  const ignorar = /(id|url|avatar|image|pic|token|type|platform|status|time|date)/i;
  const olhar = (o: Record<string, unknown>): string | undefined => {
    for (const [k, v] of Object.entries(o)) if (typeof v === "string" && v.trim() && chave.test(k) && !ignorar.test(k)) return v.trim();
    return undefined;
  };
  const direto = olhar(a);
  if (direto) return direto;
  for (const v of Object.values(a)) if (v && typeof v === "object" && !Array.isArray(v)) { const n = olhar(v as Record<string, unknown>); if (n) return n; }
  return undefined;
}

export async function contasVizard(): Promise<ContaVizard[]> {
  const r = await fetch(`${BASE}/project/social-accounts`, { headers: { VIZARDAI_API_KEY: key() }, cache: "no-store" });
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (!j) throw new VizardError(`Vizard: resposta inválida (HTTP ${r.status})`);
  if (typeof j.code === "number" && j.code !== 2000) throw new VizardError(`Vizard: ${String(j.errMsg ?? ERROS[j.code] ?? j.code)}`);
  // a resposta pode vir em formatos diferentes: aceitamos os mais comuns
  const d = j.data as Record<string, unknown> | unknown[] | undefined;
  const lista = (Array.isArray(j.publishAccounts) ? j.publishAccounts : Array.isArray(j.accounts) ? j.accounts : Array.isArray(j.socialAccounts) ? j.socialAccounts : Array.isArray(d) ? d
    : d && Array.isArray((d as Record<string, unknown>).accounts) ? (d as Record<string, unknown>).accounts
    : d && Array.isArray((d as Record<string, unknown>).socialAccounts) ? (d as Record<string, unknown>).socialAccounts : null) as Record<string, unknown>[] | null;
  if (!lista) throw new VizardError(`Vizard: formato inesperado (campos: ${Object.keys(j).join(", ")})`);
  return lista.map((a) => ({
    id: String(a.id ?? a.socialAccountId ?? a.accountId ?? a.publishAccountId ?? ""),
    platform: String(a.platform ?? a.type ?? a.socialType ?? a.channel ?? a.platformName ?? ""),
    username: (a.username ?? a.name ?? a.nickname ?? a.accountName ?? a.displayName ?? acharNome(a)) as string | undefined,
    page: (a.page ?? a.pageName) as string | undefined,
    status: a.status as string | undefined,
  })).filter((a) => a.id);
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
