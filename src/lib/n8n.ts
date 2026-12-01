import "server-only";
import { getDb, schema } from "@/lib/db";

/**
 * Disparos de saída da plataforma para o n8n.
 * URL final = N8N_WEBHOOK_BASE_URL + "/" + path  (ex.: .../webhook/tmc-delegar-tarefa)
 * Tudo fica registrado em agent_actions_log (direction = "saida").
 */
export const N8N_PATHS = {
  delegarTarefa: "tmc-delegar-tarefa",
  diagnosticoIa: "tmc-diagnostico-ia",
} as const;

export async function callN8n(
  path: string,
  payload: Record<string, unknown>,
  meta: { action: string; agent?: string | null; companyId?: number | null; clientId?: string | null; taskId?: string | null },
): Promise<{ ok: boolean; error?: string; response?: unknown }> {
  const base = process.env.N8N_WEBHOOK_BASE_URL?.replace(/\/+$/, "");
  const endpoint = base ? `${base}/${path}` : null;
  let ok = false;
  let error: string | undefined;
  let response: unknown;

  if (!endpoint) {
    error = "N8N_WEBHOOK_BASE_URL não configurada";
  } else {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.WEBHOOK_SECRET ? { "X-Webhook-Secret": process.env.WEBHOOK_SECRET } : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
      const text = await res.text();
      try {
        response = JSON.parse(text);
      } catch {
        response = text.slice(0, 2000);
      }
      ok = res.ok;
      if (!res.ok) error = `n8n respondeu ${res.status}`;
    } catch (e) {
      error = e instanceof Error ? `Falha ao chamar o n8n: ${e.message}` : "Falha ao chamar o n8n";
    }
  }

  await getDb()
    .insert(schema.agentActionsLog)
    .values({
      direction: "saida",
      source: "plataforma",
      agent: meta.agent ?? null,
      action: meta.action,
      endpoint: endpoint ?? path,
      companyId: meta.companyId ?? null,
      clientId: meta.clientId ?? null,
      taskId: meta.taskId ?? null,
      payload,
      response: (response ?? null) as never,
      status: ok ? "ok" : "erro",
      error: error ?? null,
    });

  return { ok, error, response };
}
