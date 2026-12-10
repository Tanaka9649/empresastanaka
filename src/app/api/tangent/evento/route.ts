import { neon } from "@neondatabase/serverless";

/** Evento público da landing Tangent (visita / clique em comprar). Recebe sendBeacon text/plain. */
export async function POST(req: Request) {
  try {
    const b = JSON.parse((await req.text()) || "{}");
    const tipo = b.tipo === "clique" ? "clique" : b.tipo === "visita" ? "visita" : null;
    if (!tipo) return new Response(null, { status: 204 });
    const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : null);
    const sql = neon(process.env.DATABASE_URL!);
    await sql`INSERT INTO tangent_eventos (tipo, visitante, origem, ref) VALUES (${tipo}, ${s(b.v, 40)}, ${s(b.o, 60)}, ${s(b.r, 200)})`;
  } catch {}
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
}
