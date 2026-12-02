import { ArrowDownRight, ArrowUpRight, Check, CircleAlert, ArrowRight } from "lucide-react";
import { Logo } from "@/components/deck/slides";
import { fmtNum, fmtPct } from "@/components/reports/bits";
import { BRANDS, type BrandSlug } from "@/lib/brands";
import type { ClientResults, ResultsDeckContent } from "@/lib/data/results";
import { formatBRL, formatDate, formatNumber } from "@/lib/format";
import { TASK_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { SlideDailyChart } from "./slide-charts";

const W = 1280;
const H = 720;

export type SlideCtx = {
  slug: BrandSlug;
  clientName: string;
  periodLabel: string;
  results: ClientResults;
  content: ResultsDeckContent;
  summary: string;
  dateLabel: string;
};

type Pos = { n: number; total: number };

function Frame({ ctx, pos, title, subtitle, children }: { ctx: SlideCtx; pos: Pos; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="deck-slide relative flex flex-col overflow-hidden bg-card text-foreground" style={{ width: W, height: H }}>
      <span className="absolute inset-x-0 top-0 h-2 bg-brand" />
      <header className="flex items-start justify-between gap-6 px-16 pb-5 pt-11">
        <div>
          <h2 className="text-[38px] font-semibold leading-tight tracking-tight">{title}</h2>
          {subtitle && <p className="mt-1 text-[18px] text-muted-foreground">{subtitle}</p>}
        </div>
        <Logo slug={ctx.slug} height={Math.round(28 * Math.sqrt(5.5 / BRANDS[ctx.slug].logoAspect))} />
      </header>
      <div className="min-h-0 flex-1 px-16 pb-8">{children}</div>
      <footer className="flex items-center justify-between border-t border-border px-16 py-4 text-[14px] text-muted-foreground">
        <span>
          {ctx.clientName} · {ctx.periodLabel}
        </span>
        <span className="num">
          {pos.n} / {pos.total}
        </span>
      </footer>
    </div>
  );
}

function BigDelta({ cur, prev, invert, neutral }: { cur: number | null; prev: number | null; invert?: boolean; neutral?: boolean }) {
  if (cur == null || prev == null || prev === 0) return <span className="text-[15px] text-muted-foreground">sem comparação</span>;
  const d = cur / prev - 1;
  if (!Number.isFinite(d) || Math.abs(d) < 0.005) return <span className="text-[15px] text-muted-foreground">= período anterior</span>;
  const good = invert ? d < 0 : d > 0;
  const Icon = d > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[15px] font-medium", neutral ? "text-muted-foreground" : good ? "text-ok" : "text-bad")}>
      <Icon className="h-4 w-4" />
      {Math.abs(d * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% vs anterior
    </span>
  );
}

type Tile = { label: string; value: string; cur: number | null; prev: number | null; invert?: boolean; strong?: boolean; neutral?: boolean };

function Tiles({ tiles }: { tiles: Tile[] }) {
  const cols = tiles.length <= 4 ? 2 : tiles.length <= 6 ? 3 : 4;
  return (
    <div className="grid h-full gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: "1fr" }}>
      {tiles.map((t) => (
        <div key={t.label} className={cn("flex flex-col justify-center rounded-xl border border-border px-6 py-4", t.strong && "border-brand/50 bg-brand-soft")}>
          <p className="text-[16px] font-medium text-muted-foreground">{t.label}</p>
          <p className={cn("num mt-1 text-[36px] font-semibold leading-tight tracking-tight", t.strong && "text-brand")}>{t.value}</p>
          <div className="mt-1">
            <BigDelta cur={t.cur} prev={t.prev} invert={t.invert} neutral={t.neutral} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Bullets({ items, icon: Icon, tone }: { items: string[]; icon: typeof Check; tone: string }) {
  return (
    <ul className="space-y-3">
      {items.map((t, i) => (
        <li key={i} className="flex gap-3 text-[20px] leading-snug">
          <Icon className={cn("mt-1 h-5 w-5 shrink-0", tone)} />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

function Bars({ items }: { items: { label: string; value: string; pct: number; extra?: string }[] }) {
  const max = Math.max(...items.map((i) => i.pct), 0.0001);
  return (
    <ul className="space-y-4">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-4 text-[17px]">
            <span className="truncate font-medium">{i.label}</span>
            <span className="num shrink-0 text-muted-foreground">
              <span className="font-semibold text-foreground">{i.value}</span> · {(i.pct * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
              {i.extra ? ` · ${i.extra}` : ""}
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (i.pct / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */

function Cover({ ctx }: { ctx: SlideCtx }) {
  const b = BRANDS[ctx.slug];
  return (
    <div className="deck-slide relative flex flex-col justify-between overflow-hidden text-white" style={{ width: W, height: H, background: b.color }}>
      <div className="absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-white opacity-10" />
      <div className="absolute -bottom-56 right-40 h-[420px] w-[420px] rounded-full bg-white opacity-[0.06]" />
      <div className="relative px-20 pt-20">
        <Logo slug={ctx.slug} white height={Math.round(56 * Math.sqrt(5.5 / b.logoAspect))} />
      </div>
      <div className="relative px-20">
        <p className="text-[24px] uppercase tracking-[0.2em] text-white/70">{ctx.content.title || "Relatório de resultados"}</p>
        <p className="mt-4 max-w-[1000px] text-[68px] font-semibold leading-[1.05] tracking-tight">{ctx.clientName}</p>
        <p className="mt-5 text-[28px] text-white/85">{ctx.periodLabel}</p>
      </div>
      <div className="relative flex items-end justify-between px-20 pb-16 text-[20px] text-white/70">
        <span>{b.name} · {b.tagline}</span>
        <span>{ctx.dateLabel}</span>
      </div>
    </div>
  );
}

function Summary({ ctx, pos }: { ctx: SlideCtx; pos: Pos }) {
  const hl = ctx.content.highlights.slice(0, 5);
  return (
    <Frame ctx={ctx} pos={pos} title="Resumo executivo">
      <div className={cn("grid h-full gap-10", hl.length ? "grid-cols-[1.35fr_1fr]" : "grid-cols-1")}>
        <p className={cn("whitespace-pre-line leading-relaxed", (ctx.summary?.length ?? 0) > 520 ? "text-[21px]" : "text-[25px]")}>{ctx.summary}</p>
        {hl.length > 0 && (
          <div className="rounded-xl bg-brand-soft p-7">
            <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-brand">Destaques</p>
            <Bullets items={hl} icon={Check} tone="text-ok" />
          </div>
        )}
      </div>
    </Frame>
  );
}

function indicatorTiles(r: ClientResults): Tile[] {
  if (r.kind === "meta" && r.meta) {
    const c = r.meta.current;
    const p = r.meta.previous;
    // Ordem de prioridade; entram os 8 primeiros que fazem sentido para o cliente
    const hasRevenue = c.revenue > 0 || p.revenue > 0;
    const hasAppts = c.appointments > 0 || p.appointments > 0;
    const tiles: Tile[] = [
      { label: "Investimento", value: formatBRL(c.spend), cur: c.spend, prev: p.spend, neutral: true },
      { label: "Leads", value: formatNumber(c.leads), cur: c.leads, prev: p.leads, strong: true },
      { label: "Custo por lead", value: c.cpl != null ? formatBRL(c.cpl) : "—", cur: c.cpl, prev: p.cpl, invert: true, strong: true },
      ...(hasRevenue
        ? [
            { label: "Receita atribuída", value: formatBRL(c.revenue), cur: c.revenue, prev: p.revenue },
            { label: "ROAS", value: c.roas != null ? `${fmtNum(c.roas, 1)}x` : "—", cur: c.roas, prev: p.roas },
          ]
        : []),
      ...(hasAppts
        ? [
            { label: "Agendamentos", value: formatNumber(c.appointments), cur: c.appointments, prev: p.appointments },
            { label: "Custo por agendamento", value: c.costPerAppointment != null ? formatBRL(c.costPerAppointment) : "—", cur: c.costPerAppointment, prev: p.costPerAppointment, invert: true },
          ]
        : []),
      { label: "CTR", value: fmtPct(c.ctr), cur: c.ctr, prev: p.ctr },
      { label: "CPC", value: c.cpc != null ? formatBRL(c.cpc) : "—", cur: c.cpc, prev: p.cpc, invert: true },
      { label: "Alcance", value: formatNumber(c.reach), cur: c.reach, prev: p.reach },
      { label: "CPM", value: c.cpm != null ? formatBRL(c.cpm) : "—", cur: c.cpm, prev: p.cpm, invert: true },
    ];
    return tiles.slice(0, 8);
  }
  if (r.kind === "bling" && r.bling) {
    const c = r.bling.current;
    const p = r.bling.previous;
    return [
      { label: "Faturamento bruto", value: formatBRL(c.gross), cur: c.gross, prev: p.gross, strong: true },
      { label: "Pedidos", value: formatNumber(c.orders), cur: c.orders, prev: p.orders, strong: true },
      { label: "Ticket médio", value: c.ticket != null ? formatBRL(c.ticket) : "—", cur: c.ticket, prev: p.ticket },
      { label: "Líquido (após taxas e frete)", value: formatBRL(c.net), cur: c.net, prev: p.net },
      { label: "Taxas dos marketplaces", value: formatBRL(c.fees), cur: c.fees, prev: p.fees, invert: true },
      { label: "Frete", value: formatBRL(c.shipping), cur: c.shipping, prev: p.shipping, neutral: true },
    ];
  }
  return [
    { label: "Entregas concluídas", value: formatNumber(r.delivered.length), cur: r.delivered.length, prev: null, strong: true },
    { label: "Itens em andamento", value: formatNumber(r.inProgress.length), cur: r.inProgress.length, prev: null },
  ];
}

function Indicators({ ctx, pos }: { ctx: SlideCtx; pos: Pos }) {
  const r = ctx.results;
  const sub =
    r.kind === "meta" ? `Meta Ads · comparado a ${formatDate(r.period.prevFrom)} a ${formatDate(r.period.prevTo)}` : r.kind === "bling" ? `Pedidos dos marketplaces (Bling) · comparado a ${formatDate(r.period.prevFrom)} a ${formatDate(r.period.prevTo)}` : undefined;
  return (
    <Frame ctx={ctx} pos={pos} title="Indicadores do período" subtitle={sub}>
      <Tiles tiles={indicatorTiles(r)} />
    </Frame>
  );
}

function Evolution({ ctx, pos }: { ctx: SlideCtx; pos: Pos }) {
  const r = ctx.results;
  const data =
    r.kind === "meta" && r.meta
      ? r.meta.series.map((d) => ({ date: d.date, bar: d.spend, line: d.leads }))
      : (r.bling?.series ?? []).map((d) => ({ date: d.date, bar: d.gross, line: d.orders }));
  return (
    <Frame ctx={ctx} pos={pos} title="Evolução no período" subtitle={r.kind === "meta" ? "Investimento por dia e leads gerados" : "Faturamento por dia e número de pedidos"}>
      <SlideDailyChart slug={ctx.slug} data={data} barLabel={r.kind === "meta" ? "Investimento" : "Faturamento"} lineLabel={r.kind === "meta" ? "Leads" : "Pedidos"} />
    </Frame>
  );
}

function Detail({ ctx, pos }: { ctx: SlideCtx; pos: Pos }) {
  const r = ctx.results;
  if (r.kind === "meta" && r.meta) {
    const rows = r.meta.campaigns.filter((c) => c.spend > 0 || c.leads > 0).slice(0, 7);
    return (
      <Frame ctx={ctx} pos={pos} title="Campanhas" subtitle={`${r.meta.campaigns.length} campanha(s) com veiculação no período`}>
        <table className="w-full text-[18px]">
          <thead>
            <tr className="border-b border-border text-left text-[15px] text-muted-foreground">
              <th className="py-3 font-medium">Campanha</th>
              <th className="py-3 text-right font-medium">Investimento</th>
              <th className="py-3 text-right font-medium">Leads</th>
              <th className="py-3 text-right font-medium">CPL</th>
              <th className="py-3 text-right font-medium">CTR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((c) => (
              <tr key={c.id}>
                <td className="max-w-[560px] truncate py-3.5 pr-4 font-medium">{c.name}</td>
                <td className="num py-3.5 text-right">{formatBRL(c.spend)}</td>
                <td className="num py-3.5 text-right font-semibold">{formatNumber(c.leads)}</td>
                <td className="num py-3.5 text-right">{c.cpl != null ? formatBRL(c.cpl) : "—"}</td>
                <td className="num py-3.5 text-right">{fmtPct(c.ctr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Frame>
    );
  }
  const b = r.bling!;
  return (
    <Frame ctx={ctx} pos={pos} title="Canais e produtos" subtitle="Participação de cada marketplace e produtos que mais venderam">
      <div className="grid h-full grid-cols-2 gap-12">
        <div>
          <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-muted-foreground">Marketplaces</p>
          <Bars items={b.marketplaces.slice(0, 6).map((m) => ({ label: m.label, value: formatBRL(m.gross), pct: m.share, extra: `${formatNumber(m.orders)} ped.` }))} />
        </div>
        <div>
          <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-muted-foreground">Produtos mais vendidos (curva ABC)</p>
          <ul className="divide-y divide-border">
            {b.abc.slice(0, 7).map((p) => (
              <li key={p.name} className="flex items-center gap-3 py-2.5 text-[17px]">
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[13px] font-bold", p.cls === "A" ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground")}>{p.cls}</span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="num shrink-0 text-muted-foreground">{formatNumber(p.qty)} un.</span>
                <span className="num w-[130px] shrink-0 text-right font-semibold">{formatBRL(p.revenue)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Frame>
  );
}

function Audience({ ctx, pos }: { ctx: SlideCtx; pos: Pos }) {
  const f = ctx.results.forms!;
  const cities = f.cities.slice(0, 7).map((c) => ({ label: c.city, value: formatNumber(c.count), pct: c.pct, extra: c.cpl != null ? `CPL ${formatBRL(c.cpl)}` : undefined }));
  const solar = ctx.slug === "fecha-mais-solar";
  const dist = solar ? f.solar.billDist : f.rino.procedures;
  return (
    <Frame ctx={ctx} pos={pos} title="Quem chegou pelos formulários" subtitle={`${formatNumber(f.total)} lead(s) de formulário no período`}>
      <div className="grid h-full grid-cols-2 gap-12">
        <div>
          <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-muted-foreground">Cidades</p>
          <Bars items={cities} />
        </div>
        <div>
          {solar ? (
            <div className="mb-6 grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-border p-5">
                <p className="text-[15px] text-muted-foreground">Consumo médio</p>
                <p className="num mt-1 text-[32px] font-semibold">{f.solar.avgKwh != null ? `${fmtNum(f.solar.avgKwh)} kWh` : "—"}</p>
              </div>
              <div className="rounded-xl border border-border p-5">
                <p className="text-[15px] text-muted-foreground">Conta de luz média</p>
                <p className="num mt-1 text-[32px] font-semibold">{f.solar.avgBill != null ? formatBRL(f.solar.avgBill) : "—"}</p>
              </div>
            </div>
          ) : (
            f.rino.firstSurgery.length > 0 && (
              <div className="mb-6 flex gap-4">
                {f.rino.firstSurgery.map((d) => (
                  <div key={d.label} className="flex-1 rounded-xl border border-border p-5">
                    <p className="text-[15px] text-muted-foreground">{d.label}</p>
                    <p className="num mt-1 text-[32px] font-semibold">{Math.round(d.pct * 100)}%</p>
                  </div>
                ))}
              </div>
            )
          )}
          <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-muted-foreground">{solar ? "Faixa da conta de luz" : "Procedimento de interesse"}</p>
          <Bars items={dist.slice(0, solar ? 5 : 4).map((d) => ({ label: d.label, value: formatNumber(d.count), pct: d.pct }))} />
        </div>
      </div>
    </Frame>
  );
}

function Deliveries({ ctx, pos }: { ctx: SlideCtx; pos: Pos }) {
  const r = ctx.results;
  const status = (s: string) => TASK_STATUS.find((t) => t.id === s)?.label ?? s;
  return (
    <Frame ctx={ctx} pos={pos} title="Entregas do período" subtitle="O que foi feito e o que está em andamento">
      <div className="grid h-full grid-cols-2 gap-12">
        <div>
          <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-ok">Concluído ({r.delivered.length})</p>
          {r.delivered.length ? (
            <Bullets items={r.delivered.slice(0, 8).map((d) => d.title)} icon={Check} tone="text-ok" />
          ) : (
            <p className="text-[18px] text-muted-foreground">Nenhuma entrega registrada no período.</p>
          )}
          {r.delivered.length > 8 && <p className="mt-3 text-[16px] text-muted-foreground">+ {r.delivered.length - 8} outra(s)</p>}
        </div>
        <div>
          <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-muted-foreground">Em andamento ({r.inProgress.length})</p>
          <ul className="space-y-3">
            {r.inProgress.slice(0, 8).map((t, i) => (
              <li key={i} className="flex items-baseline justify-between gap-4 text-[19px]">
                <span className="truncate">{t.title}</span>
                <span className="shrink-0 text-[15px] text-muted-foreground">
                  {status(t.status)}
                  {t.dueDate ? ` · ${formatDate(t.dueDate)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Frame>
  );
}

function NextSteps({ ctx, pos }: { ctx: SlideCtx; pos: Pos }) {
  const att = ctx.content.attention.slice(0, 6);
  const next = ctx.content.nextSteps.slice(0, 6);
  return (
    <Frame ctx={ctx} pos={pos} title={att.length ? "Pontos de atenção e próximos passos" : "Próximos passos"}>
      <div className={cn("grid h-full gap-10", att.length && next.length ? "grid-cols-2" : "grid-cols-1")}>
        {att.length > 0 && (
          <div className="rounded-xl border border-warn/40 bg-warn/5 p-7">
            <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-warn">Atenção</p>
            <Bullets items={att} icon={CircleAlert} tone="text-warn" />
          </div>
        )}
        {next.length > 0 && (
          <div className="rounded-xl bg-brand-soft p-7">
            <p className="mb-4 text-[15px] font-semibold uppercase tracking-wider text-brand">Próximos passos</p>
            <Bullets items={next} icon={ArrowRight} tone="text-brand" />
          </div>
        )}
      </div>
    </Frame>
  );
}

/** Monta os slides visíveis (respeita os desmarcados no editor e pula os que ficariam vazios) */
export function buildResultSlides(ctx: SlideCtx): { id: string; title: string; node: React.ReactNode }[] {
  const r = ctx.results;
  const hasData = r.kind === "meta" ? !!r.meta && (r.meta.current.spend > 0 || r.meta.current.leads > 0) : r.kind === "bling" ? !!r.bling && r.bling.current.orders > 0 : false;
  const defs: { id: string; title: string; show: boolean; C: (p: { ctx: SlideCtx; pos: Pos }) => React.ReactNode }[] = [
    { id: "capa", title: "Capa", show: true, C: ({ ctx }) => <Cover ctx={ctx} /> },
    { id: "resumo", title: "Resumo executivo", show: !!ctx.summary.trim() || ctx.content.highlights.length > 0, C: Summary },
    { id: "indicadores", title: "Indicadores", show: r.kind === "geral" || hasData, C: Indicators },
    { id: "evolucao", title: "Evolução", show: r.kind !== "geral" && hasData, C: Evolution },
    { id: "detalhe", title: r.kind === "meta" ? "Campanhas" : "Canais e produtos", show: r.kind !== "geral" && hasData, C: Detail },
    { id: "publico", title: "Formulários e cidades", show: r.kind === "meta" && (r.forms?.total ?? 0) > 0, C: Audience },
    { id: "entregas", title: "Entregas", show: r.delivered.length > 0, C: Deliveries },
    { id: "proximos", title: "Próximos passos", show: ctx.content.attention.length + ctx.content.nextSteps.length > 0, C: NextSteps },
  ];
  const visible = defs.filter((d) => d.show && (d.id === "capa" || !ctx.content.hidden.includes(d.id)));
  return visible.map((d, i) => ({ id: d.id, title: d.title, node: <d.C ctx={ctx} pos={{ n: i + 1, total: visible.length }} /> }));
}
