import "server-only";
import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { SESSION_COOKIE, TEAM_COOKIE, verifySessionToken, verifyTeamSessionToken, type Papel } from "@/lib/auth";
import { hashPassword } from "@/lib/password";

export type PapelSessao = Papel | "dono";
const NIVEL: Record<PapelSessao, number> = { ver: 1, editar: 2, aprovar: 3, dono: 4 };

/** ver < editar (monta fluxos) < aprovar (aprova e publica) < dono */
export const pode = (papel: PapelSessao, precisa: PapelSessao) => NIVEL[papel] >= NIVEL[precisa];

const rows = <T,>(r: unknown) => (((r as { rows?: unknown[] }).rows ?? []) as T[]);

/** Quem está usando: o dono (login principal) ou alguém da equipe (conferido no banco a cada pedido). */
export async function sessaoAtual(): Promise<{ id: string; nome: string; papel: PapelSessao } | null> {
  const c = await cookies();
  if (await verifySessionToken(c.get(SESSION_COOKIE)?.value)) return { id: "dono", nome: "Tanaka", papel: "dono" };
  const t = await verifyTeamSessionToken(c.get(TEAM_COOKIE)?.value);
  if (!t) return null;
  const u = rows<{ nome: string; papel: Papel; ativo: boolean }>(await getDb().execute(sql`SELECT nome, papel, ativo FROM usuarios_equipe WHERE id = ${t.id}::uuid`))[0];
  if (!u || !u.ativo) return null;
  return { id: t.id, nome: u.nome, papel: u.papel };
}

export type Membro = { id: string; nome: string; email: string; papel: Papel; ativo: boolean; criado_em: string; ultimo_login: string | null };

export async function listarEquipe() {
  return rows<Membro>(await getDb().execute(sql`SELECT id, nome, email, papel, ativo, criado_em, ultimo_login FROM usuarios_equipe ORDER BY criado_em`));
}

export async function criarMembro(d: { nome: string; email: string; senha: string; papel: Papel }) {
  if (d.senha.length < 10) throw new Error("A senha precisa ter pelo menos 10 caracteres.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) throw new Error("E-mail inválido.");
  if (d.email.trim().toLowerCase() === process.env.ADMIN_EMAIL?.trim().toLowerCase()) throw new Error("Esse e-mail é o do dono.");
  await getDb().execute(sql`INSERT INTO usuarios_equipe (nome, email, senha_hash, papel) VALUES (${d.nome.trim()}, ${d.email.trim().toLowerCase()}, ${hashPassword(d.senha)}, ${d.papel})`);
}

export async function atualizarMembro(id: string, d: { papel?: Papel; ativo?: boolean; senha?: string }) {
  const db = getDb();
  if (d.papel) await db.execute(sql`UPDATE usuarios_equipe SET papel = ${d.papel} WHERE id = ${id}::uuid`);
  if (typeof d.ativo === "boolean") await db.execute(sql`UPDATE usuarios_equipe SET ativo = ${d.ativo} WHERE id = ${id}::uuid`);
  if (d.senha) {
    if (d.senha.length < 10) throw new Error("A senha precisa ter pelo menos 10 caracteres.");
    await db.execute(sql`UPDATE usuarios_equipe SET senha_hash = ${hashPassword(d.senha)} WHERE id = ${id}::uuid`);
  }
}
