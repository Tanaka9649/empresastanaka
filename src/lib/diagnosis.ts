import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { readDeckContent } from "@/lib/data/results";

type Json = Record<string, unknown>;

const text = (o: Json, ...keys: string[]) => {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "string" && v.trim()) return v.trim().slice(0, 6000);
  }
  return null;
};

/** Aceita lista JSON ou texto com um item por linha (com ou sem marcador "-", "•", "1.") */
const list = (o: Json, ...keys: string[]): string[] | null => {
  for (const k of keys) {
    const v = o[k];
    if (Array.isArray(v)) return v.map((x) => String(typeof x === "object" && x ? ((x as Json).texto ?? (x as Json).text ?? JSON.stringify(x)) : x).trim()).filter(Boolean).slice(0, 12);
    if (typeof v === "string" && v.trim())
      return v
        .split("\n")
        .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim())
        .filter(Boolean)
        .slice(0, 12);
  }
  return null;
};

/** Extrai o diagnóstico da resposta do agente (o n8n pode embrulhar em { output }, { data } ou num array) */
export function parseDiagnosis(raw: unknown): { summary: string | null; highlights: string[] | null; attention: string[] | null; nextSteps: string[] | null } | null {
  let o: unknown = raw;
  if (Array.isArray(o)) o = o[0];
  if (typeof o === "string") {
    const s = o.trim();
    try {
      o = JSON.parse(s);
    } catch {
      return s.length > 20 ? { summary: s.slice(0, 6000), highlights: null, attention: null, nextSteps: null } : null;
    }
  }
  if (!o || typeof o !== "object") return null;
  let j = o as Json;
  for (const wrap of ["diagnostico", "output", "data", "json", "result"]) {
    const inner = j[wrap];
    if (inner && typeof inner === "object" && !Array.isArray(inner)) {
      j = inner as Json;
      break;
    }
    if (typeof inner === "string" && wrap !== "diagnostico") {
      const p = parseDiagnosis(inner);
      if (p) return p;
    }
  }
  const out = {
    summary: text(j, "resumo", "resumo_executivo", "summary", "executive_summary", "diagnostico", "texto"),
    highlights: list(j, "destaques", "highlights", "pontos_fortes", "conquistas"),
    attention: list(j, "atencao", "pontos_de_atencao", "pontos_atencao", "riscos", "attention"),
    nextSteps: list(j, "proximos_passos", "next_steps", "recomendacoes", "acoes"),
  };
  return out.summary || out.highlights || out.attention || out.nextSteps ? out : null;
}

/** Grava o diagnóstico na apresentação. Só substitui o que veio preenchido. */
export async function applyDiagnosis(deckId: string, d: NonNullable<ReturnType<typeof parseDiagnosis>>, agent?: string | null) {
  const db = getDb();
  const deck = await db.query.presentationDecks.findFirst({ where: and(eq(schema.presentationDecks.id, deckId)) });
  if (!deck) return null;
  const c = readDeckContent(deck.slides);
  await db
    .update(schema.presentationDecks)
    .set({
      executiveSummary: d.summary ?? deck.executiveSummary,
      nextSteps: d.nextSteps ? d.nextSteps.join("\n") : deck.nextSteps,
      aiGeneratedAt: new Date(),
      slides: {
        ...c,
        highlights: d.highlights ?? c.highlights,
        attention: d.attention ?? c.attention,
        nextSteps: d.nextSteps ?? c.nextSteps,
        ai: { status: "ok", requestedAt: c.ai?.requestedAt, error: null, agent: agent ?? c.ai?.agent },
      },
      updatedAt: new Date(),
    })
    .where(eq(schema.presentationDecks.id, deckId));
  return deck;
}
