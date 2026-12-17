import "server-only";
import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { SESSION_COOKIE, TEAM_COOKIE, verifySessionToken, verifyTeamSessionToken, type AreaEquipe, type Papel } from "@/lib/auth";
import { hashPassword } from "@/lib/password";

export type PapelSessao = Papel | "dono";
const NIVEL: Record<PapelSessao, number> = { ver: 1, editar: 2, aprovar: 3, dono: 4 };

/** ver < editar (monta fluxos) < aprovar (aprova e publica) < dono */
export const pode = (papel: PapelSessao, precisa: PapelSessao) => NIVEL[papel] >= NIVEL[precisa];

const rows = <T,>(r: unknown) => (((r as { rows?: unknown[] }).rows ?? []) as T[]);

let colunaArea = false;
/** Coluna "area" (estudio | marketing), criada no primeiro uso. */
export async function garantirColunaArea() {
  if (colunaArea) return;
  await getDb().execute(sql`ALTER TABLE usuarios_equipe ADD COLUMN IF NOT EXISTS area text NOT NULL DEFAULT 'estudio'`);
  colunaArea = true;
}

/** Quem está usando: o dono (login principal) ou alguém da equipe (conferido no banco a cada pedido). */
export async function sessaoAtual(): Promise<{ id: string; nome: string; papel: PapelSessao; area: AreaEquipe | "tudo" } | null> {
  const c = await cookies();
  if (await verifySessionToken(c.get(SESSION_COOKIE)?.value)) return { id: "dono", nome: "Tanaka", papel: "dono", area: "tudo" };
  const t = await verifyTeamSessionToken(c.get(TEAM_COOKIE)?.value);
  if (!t) return null;
  await garantirColunaArea();
  const u = rows<{ nome: string; papel: Papel; ativo: boolean; area: AreaEquipe }>(await getDb().execute(sql`SELECT nome, papel, ativo, area FROM usuarios_equipe WHERE id = ${t.id}::uuid`))[0];
  if (!u || !u.ativo) return null;
  return { id: t.id, nome: u.nome, papel: u.papel, area: u.area === "marketing" ? "marketing" : "estudio" };
}

export type Membro = { id: string; nome: string; email: string; papel: Papel; area: AreaEquipe; ativo: boolean; criado_em: string; ultimo_login: string | null };

export async function listarEquipe() {
  await garantirColunaArea();
  return rows<Membro>(await getDb().execute(sql`SELECT id, nome, email, papel, area, ativo, criado_em, ultimo_login FROM usuarios_equipe ORDER BY criado_em`));
}

export async function criarMembro(d: { nome: string; email: string; senha: string; papel: Papel; area?: AreaEquipe }) {
  await garantirColunaArea();
  if (d.senha.length < 10) throw new Error("A senha precisa ter pelo menos 10 caracteres.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) throw new Error("E-mail inválido.");
  if (d.email.trim().toLowerCase() === process.env.ADMIN_EMAIL?.trim().toLowerCase()) throw new Error("Esse e-mail é o do dono.");
  await getDb().execute(sql`INSERT INTO usuarios_equipe (nome, email, senha_hash, papel, area) VALUES (${d.nome.trim()}, ${d.email.trim().toLowerCase()}, ${hashPassword(d.senha)}, ${d.papel}, ${d.area ?? "estudio"})`);
}

export async function atualizarMembro(id: string, d: { papel?: Papel; ativo?: boolean; senha?: string; area?: AreaEquipe }) {
  const db = getDb();
  if (d.area) { await garantirColunaArea(); await db.execute(sql`UPDATE usuarios_equipe SET area = ${d.area} WHERE id = ${id}::uuid`); }
  if (d.papel) await db.execute(sql`UPDATE usuarios_equipe SET papel = ${d.papel} WHERE id = ${id}::uuid`);
  if (typeof d.ativo === "boolean") await db.execute(sql`UPDATE usuarios_equipe SET ativo = ${d.ativo} WHERE id = ${id}::uuid`);
  if (d.senha) {
    if (d.senha.length < 10) throw new Error("A senha precisa ter pelo menos 10 caracteres.");
    await db.execute(sql`UPDATE usuarios_equipe SET senha_hash = ${hashPassword(d.senha)} WHERE id = ${id}::uuid`);
  }
}
