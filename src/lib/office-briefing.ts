import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

/* Relatório vivo que acompanha TODA pergunta feita aos agentes no escritório.
   Assim eles respondem na hora, sem precisar buscar dados por ferramenta. */

let cache: { at: number; text: string } | null = null;
const TTL = 2 * 60_000;

const brl = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;
const STAGE: Record<string, string> = {
  novo: "novos",
  em_contato: "em contato",
  pre_orcamento: "pré-orçamento",
  avaliacao_agendada: "avaliação agendada",
  fechou: "fechados",
  perdido: "perdidos",
};

export async function getOfficeBriefing(): Promise<string> {
  if (cache && Date.now() - cache.at < TTL) return cache.text;
  const db = getDb();
  const hoje = sql`(now() AT TIME ZONE 'America/Sao_Paulo')::date`;
  const dia = sql`(COALESCE(l.lead_created_at, l.created_at) AT TIME ZONE 'America/Sao_Paulo')::date`;
  const res = await db.execute(sql`
    SELECT c.id, c.name,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id AND ${dia} = ${hoje})::int AS hoje,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id AND ${dia} = ${hoje} - 1)::int AS ontem,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id AND ${dia} >= ${hoje} - 6)::int AS sete,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id AND ${dia} >= date_trunc('month', ${hoje}))::int AS mes,
      (SELECT count(*) FROM meta_form_leads l WHERE l.client_id = c.id AND l.status = 'novo'
         AND COALESCE(l.lead_created_at, l.created_at) < now() - interval '24 hours')::int AS parados,
      (SELECT COALESCE(sum(spend),0) FROM meta_campaigns_daily m WHERE m.client_id = c.id AND m.date >= ${hoje} - 6)::float8 AS gasto,
      (SELECT COALESCE(sum(leads),0) FROM meta_campaigns_daily m WHERE m.client_id = c.id AND m.date >= ${hoje} - 6)::int AS mleads,
      (SELECT COALESCE(json_object_agg(status, n), '{}'::json) FROM
         (SELECT status, count(*) n FROM meta_form_leads l WHERE l.client_id = c.id GROUP BY status) s) AS etapas,
      (SELECT COALESCE(json_agg(x), '[]'::json) FROM
         (SELECT COALESCE(l.full_name,'(sem nome)') AS nome, l.city AS cidade FROM meta_form_leads l
          WHERE l.client_id = c.id AND ${dia} = ${hoje} ORDER BY l.created_at DESC LIMIT 4) x) AS ultimos
    FROM clients c
    WHERE EXISTS (SELECT 1 FROM meta_form_leads l WHERE l.client_id = c.id)
       OR EXISTS (SELECT 1 FROM meta_campaigns_daily m WHERE m.client_id = c.id AND m.date >= ${hoje} - 30)
    ORDER BY c.name`);
  const rows = ((res as unknown as { rows?: unknown[] }).rows ?? (res as unknown as unknown[])) as Record<string, unknown>[];
  const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  const linhas = rows.map((r) => {
    const gasto = Number(r.gasto ?? 0);
    const ml = Number(r.mleads ?? 0) || Number(r.sete ?? 0);
    const etapas = Object.entries((r.etapas as Record<string, number>) ?? {})
      .map(([k, v]) => `${v} ${STAGE[k] ?? k}`)
      .join(", ");
    const ult = ((r.ultimos as { nome: string; cidade: string | null }[]) ?? []).map((u) => `${u.nome}${u.cidade ? ` (${u.cidade})` : ""}`).join("; ");
    return (
      `- ${r.name}: hoje ${r.hoje} leads, ontem ${r.ontem}, 7 dias ${r.sete}, no mês ${r.mes}.` +
      (gasto > 0 ? ` Gasto 7 dias ${brl(gasto)}, CPL ${ml ? brl(gasto / ml) : "—"}.` : " Gasto ainda não sincronizado.") +
      (etapas ? ` CRM: ${etapas}.` : "") +
      (Number(r.parados) ? ` ATENÇÃO: ${r.parados} lead(s) parado(s) há mais de 24h sem contato.` : "") +
      (ult ? ` Leads de hoje: ${ult}.` : "")
    );
  });
  const total = rows.reduce((a, r) => a + Number(r.hoje ?? 0), 0);
  const text = `RELATÓRIO ATUAL DA PLATAFORMA (${agora}). Total de leads hoje: ${total}.\n${linhas.join("\n") || "- Sem dados ainda."}`;
  cache = { at: Date.now(), text };
  return text;
}
