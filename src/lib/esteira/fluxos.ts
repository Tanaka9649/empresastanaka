import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { modelo, resolver, type Bloco, type Ligacao, type Resolvido, type TipoFluxo } from "./blocos";

export type Fluxo = { id: string; account_slug: string; tipo: TipoFluxo; nome: string; nodes: Bloco[]; edges: Ligacao[]; ativo: boolean; atualizado_por: string | null; updated_at: string };

const rows = <T,>(r: unknown) => (((r as { rows?: unknown[] }).rows ?? []) as T[]);
export const TIPOS: TipoFluxo[] = ["cortes", "noticias", "react", "combinar"];
const NOMES: Record<TipoFluxo, string> = { cortes: "Cortes de live/palestra", noticias: "Notícias", react: "React a virais", combinar: "Combinar trechos" };

/** Lista os 4 fluxos da empresa; cria a partir do modelo os que ainda não existem. */
export async function listarFluxos(conta: string): Promise<Fluxo[]> {
  const db = getDb();
  const existentes = rows<Fluxo>(await db.execute(sql`SELECT * FROM esteira_fluxos WHERE account_slug = ${conta}`));
  for (const t of TIPOS.filter((t) => !existentes.some((f) => f.tipo === t))) {
    const m = modelo(t);
    await db.execute(sql`INSERT INTO esteira_fluxos (account_slug, tipo, nome, nodes, edges) VALUES (${conta}, ${t}, ${NOMES[t]}, ${JSON.stringify(m.nodes)}::jsonb, ${JSON.stringify(m.edges)}::jsonb) ON CONFLICT DO NOTHING`);
  }
  const todos = rows<Fluxo>(await db.execute(sql`SELECT * FROM esteira_fluxos WHERE account_slug = ${conta}`));
  return TIPOS.map((t) => todos.find((f) => f.tipo === t)!).filter(Boolean);
}

export async function salvarFluxo(conta: string, tipo: TipoFluxo, d: { nodes: Bloco[]; edges: Ligacao[]; ativo?: boolean; por?: string }) {
  if (!TIPOS.includes(tipo)) throw new Error("tipo de fluxo inválido");
  if (!Array.isArray(d.nodes) || !Array.isArray(d.edges) || d.nodes.length > 40 || d.edges.length > 80) throw new Error("fluxo inválido");
  await getDb().execute(sql`
    UPDATE esteira_fluxos SET nodes = ${JSON.stringify(d.nodes)}::jsonb, edges = ${JSON.stringify(d.edges)}::jsonb,
      ativo = COALESCE(${d.ativo ?? null}, ativo), atualizado_por = ${d.por ?? null}, updated_at = now()
    WHERE account_slug = ${conta} AND tipo = ${tipo}`);
}

export async function restaurarModelo(conta: string, tipo: TipoFluxo, por?: string) {
  const m = modelo(tipo);
  await salvarFluxo(conta, tipo, { ...m, por });
}

/** Configuração efetiva do fluxo da empresa para um tipo (usada pelo worker e pela publicação). */
export async function fluxoResolvido(conta: string, tipo: TipoFluxo): Promise<(Resolvido & { ativo: boolean }) | null> {
  const f = rows<Fluxo>(await getDb().execute(sql`SELECT * FROM esteira_fluxos WHERE account_slug = ${conta} AND tipo = ${tipo}`))[0];
  if (!f) {
    const m = modelo(tipo);
    return { ...resolver(tipo, m.nodes, m.edges), ativo: true };
  }
  return { ...resolver(tipo, f.nodes, f.edges), ativo: f.ativo };
}
