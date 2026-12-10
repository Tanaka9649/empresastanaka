import { neon } from "@neondatabase/serverless";
import { PageHeader } from "@/components/kpi";

export const metadata = { title: "Landing Tangent" };
export const dynamic = "force-dynamic";

type Linha = { dia: string; visitas: number; visitantes: number; cliques: number; clicantes: number };
type Origem = { origem: string; visitantes: number; clicantes: number };

export default async function TangentPage() {
  const sql = neon(process.env.DATABASE_URL!);
  const tz = "America/Sao_Paulo";
  const tot = (await sql`SELECT
      count(*) FILTER (WHERE tipo='visita')::int visitas,
      count(DISTINCT visitante) FILTER (WHERE tipo='visita')::int visitantes,
      count(*) FILTER (WHERE tipo='clique')::int cliques,
      count(DISTINCT visitante) FILTER (WHERE tipo='clique')::int clicantes
    FROM tangent_eventos`)[0] as Omit<Linha, "dia">;
  const dias = (await sql`SELECT (criado_em AT TIME ZONE 'America/Sao_Paulo')::date d, to_char((criado_em AT TIME ZONE 'America/Sao_Paulo')::date,'DD/MM') dia,
      count(*) FILTER (WHERE tipo='visita')::int visitas,
      count(DISTINCT visitante) FILTER (WHERE tipo='visita')::int visitantes,
      count(*) FILTER (WHERE tipo='clique')::int cliques,
      count(DISTINCT visitante) FILTER (WHERE tipo='clique')::int clicantes
    FROM tangent_eventos GROUP BY 1, 2 ORDER BY 1 DESC LIMIT 30`) as Linha[];
  const origens = (await sql`SELECT coalesce(nullif(origem,''),'direto') origem,
      count(DISTINCT visitante) FILTER (WHERE tipo='visita')::int visitantes,
      count(DISTINCT visitante) FILTER (WHERE tipo='clique')::int clicantes
    FROM tangent_eventos GROUP BY 1 ORDER BY 2 DESC LIMIT 20`) as Origem[];
  const taxa = (c: number, v: number) => (v ? ((c / v) * 100).toFixed(1).replace(".", ",") + "%" : "—");
  const card = "rounded-xl border bg-card p-5";
  return (
    <>
      <PageHeader title="Landing Tangent" description="Quem entrou em tangent-animacoes.vercel.app e quem clicou em comprar. Vendas confirmadas ficam na Cakto." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={card}><div className="text-sm text-muted-foreground">Pessoas que entraram</div><div className="text-3xl font-bold">{tot.visitantes}</div><div className="text-xs text-muted-foreground">{tot.visitas} visitas no total</div></div>
        <div className={card}><div className="text-sm text-muted-foreground">Pessoas que clicaram em comprar</div><div className="text-3xl font-bold">{tot.clicantes}</div><div className="text-xs text-muted-foreground">{tot.cliques} cliques no total</div></div>
        <div className={card}><div className="text-sm text-muted-foreground">Taxa de clique</div><div className="text-3xl font-bold">{taxa(tot.clicantes, tot.visitantes)}</div><div className="text-xs text-muted-foreground">clicaram ÷ entraram</div></div>
        <div className={card}><div className="text-sm text-muted-foreground">Hoje</div><div className="text-3xl font-bold">{dias[0]?.dia === new Date().toLocaleDateString("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit" }) ? `${dias[0].visitantes} / ${dias[0].clicantes}` : "0 / 0"}</div><div className="text-xs text-muted-foreground">entraram / clicaram</div></div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className={card}>
          <h2 className="mb-3 font-semibold">Por dia</h2>
          <table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th>Dia</th><th>Entraram</th><th>Clicaram</th><th>Taxa</th></tr></thead>
            <tbody>{dias.map((d) => <tr key={d.dia} className="border-t"><td className="py-2">{d.dia}</td><td>{d.visitantes}</td><td>{d.clicantes}</td><td>{taxa(d.clicantes, d.visitantes)}</td></tr>)}
            {!dias.length && <tr><td colSpan={4} className="py-4 text-muted-foreground">Ainda sem visitas.</td></tr>}</tbody></table>
        </div>
        <div className={card}>
          <h2 className="mb-3 font-semibold">De onde vieram</h2>
          <p className="mb-2 text-xs text-muted-foreground">Use links com ?utm_source=instagram, ?utm_source=tiktok etc. para separar.</p>
          <table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th>Origem</th><th>Entraram</th><th>Clicaram</th><th>Taxa</th></tr></thead>
            <tbody>{origens.map((o) => <tr key={o.origem} className="border-t"><td className="py-2">{o.origem}</td><td>{o.visitantes}</td><td>{o.clicantes}</td><td>{taxa(o.clicantes, o.visitantes)}</td></tr>)}</tbody></table>
        </div>
      </div>
    </>
  );
}
