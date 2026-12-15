import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

/** Modelos de estilo salvos pelo Estúdio (valem para todas as empresas). */
export type ModeloEstilo = { id: string; nome: string; config: Record<string, unknown>; criado_por: string | null; updated_at: string };

const rows = <T,>(r: unknown) => (((r as { rows?: unknown[] }).rows ?? []) as T[]);
let pronta = false;

async function garantirTabela() {
  if (pronta) return;
  await getDb().execute(sql`CREATE TABLE IF NOT EXISTS esteira_modelos_estilo (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL UNIQUE, config jsonb NOT NULL,
    criado_por text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`);
  pronta = true;
}

export async function listarModelos(): Promise<ModeloEstilo[]> {
  await garantirTabela();
  return rows<ModeloEstilo>(await getDb().execute(sql`SELECT id, nome, config, criado_por, updated_at FROM esteira_modelos_estilo ORDER BY nome`));
}

/** Salva com o nome; se já existir um modelo com esse nome, atualiza. */
export async function salvarModelo(nome: string, config: Record<string, unknown>, por: string) {
  await garantirTabela();
  const n = nome.trim().slice(0, 60);
  if (!n) throw new Error("Dê um nome ao modelo.");
  const { nome: _ignorado, ...resto } = config;
  void _ignorado;
  await getDb().execute(sql`INSERT INTO esteira_modelos_estilo (nome, config, criado_por) VALUES (${n}, ${JSON.stringify({ ...resto, nome: n })}::jsonb, ${por})
    ON CONFLICT (nome) DO UPDATE SET config = EXCLUDED.config, criado_por = EXCLUDED.criado_por, updated_at = now()`);
}

export async function apagarModelo(id: string) {
  await garantirTabela();
  await getDb().execute(sql`DELETE FROM esteira_modelos_estilo WHERE id = ${id}::uuid`);
}
