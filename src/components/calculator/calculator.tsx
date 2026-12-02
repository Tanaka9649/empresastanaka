"use client";

import { useMemo, useState, useTransition } from "react";
import { Save, Trophy } from "lucide-react";
import { saveSimulation } from "@/app/actions/marketplace";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { bestChannel, calculate, type CalcInput, type ChannelFee } from "@/lib/marketplaces";
import { cn } from "@/lib/utils";

const brl = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const pct = (v: number | null) => (v == null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`);
const parse = (s: string) => {
  const t = s.trim().replace(/[R$\s%]/g, "");
  if (!t) return null;
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Number.isFinite(n) ? n : null;
};

export function MarketplaceCalculator({
  fees,
  clientId,
  clients,
}: {
  fees: ChannelFee[];
  clientId?: string | null; // fixo quando aberto dentro do cliente
  clients?: { id: string; name: string }[]; // seletor quando aberto pela página da calculadora
}) {
  const [product, setProduct] = useState("");
  const [sku, setSku] = useState("");
  const [cost, setCost] = useState("");
  const [tax, setTax] = useState("6");
  const [ship, setShip] = useState("");
  const [acos, setAcos] = useState("");
  const [price, setPrice] = useState("");
  const [margin, setMargin] = useState("20");
  const [target, setTarget] = useState<string>(clientId ?? "");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();

  const inp: CalcInput | null = useMemo(() => {
    const c = parse(cost);
    if (c == null || c < 0) return null;
    return {
      cost: c,
      taxPct: parse(tax) ?? 0,
      shipping: parse(ship) ?? 0,
      acosPct: parse(acos) ?? 0,
      price: parse(price),
      targetMarginPct: parse(margin),
    };
  }, [cost, tax, ship, acos, price, margin]);

  const rows = useMemo(() => (inp && (inp.price != null || inp.targetMarginPct != null) ? calculate(fees, inp) : []), [fees, inp]);
  const byPrice = inp?.price != null;
  const best = rows.length ? bestChannel(rows, byPrice) : null;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Produto" className="md:col-span-2">
          <Input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Ex.: Kit 3 toalhas de banho" />
        </Field>
        <Field label="SKU (opcional)">
          <Input value={sku} onChange={(e) => setSku(e.target.value)} />
        </Field>
        {clients ? (
          <Field label="Salvar no cliente">
            <Select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">— Sem cliente —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <div />
        )}
        <Field label="Custo do produto (R$) *">
          <Input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" placeholder="0,00" />
        </Field>
        <Field label="Imposto sobre a venda (%)">
          <Input value={tax} onChange={(e) => setTax(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Frete / custo fixo por venda (R$)">
          <Input value={ship} onChange={(e) => setShip(e.target.value)} inputMode="decimal" placeholder="Opcional" />
        </Field>
        <Field label="Custo de anúncio — ACOS (%)">
          <Input value={acos} onChange={(e) => setAcos(e.target.value)} inputMode="decimal" placeholder="Opcional" />
        </Field>
        <Field label="Preço de venda (R$)" className="md:col-span-2">
          <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="Deixe vazio para calcular o preço pela margem" />
        </Field>
        <Field label="Margem líquida desejada (%)" className="md:col-span-2">
          <Input value={margin} onChange={(e) => setMargin(e.target.value)} inputMode="decimal" />
        </Field>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
          Informe o custo do produto e o preço de venda ou a margem desejada para comparar os 5 marketplaces.
        </p>
      ) : (
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-2 font-medium">Canal</th>
                <th className="px-3 py-2 text-right font-medium">Preço</th>
                <th className="px-3 py-2 text-right font-medium">Comissão</th>
                <th className="px-3 py-2 text-right font-medium">Tarifa fixa</th>
                <th className="px-3 py-2 text-right font-medium">Imposto</th>
                <th className="px-3 py-2 text-right font-medium">Anúncio</th>
                <th className="px-3 py-2 text-right font-medium">Frete</th>
                <th className="px-3 py-2 text-right font-medium">Lucro líquido</th>
                <th className="px-3 py-2 text-right font-medium">Margem</th>
                <th className="px-5 py-2 text-right font-medium">Preço sugerido{inp?.targetMarginPct != null ? ` (${inp.targetMarginPct}%)` : ""}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const isBest = r.channel === best;
                return (
                  <tr key={r.channel} className={cn(isBest && "bg-ok/10")}>
                    <td className="px-5 py-2.5 font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        {isBest && <Trophy className="h-3.5 w-3.5 text-ok" aria-label="Mais rentável" />}
                        {r.label}
                      </span>
                    </td>
                    <td className="num px-3 py-2.5 text-right">{brl(r.price)}</td>
                    <td className="num px-3 py-2.5 text-right">
                      {brl(r.commission)} <span className="text-[11px] text-muted-foreground">({r.commissionPct.toLocaleString("pt-BR")}%)</span>
                    </td>
                    <td className="num px-3 py-2.5 text-right">{brl(r.fixed)}</td>
                    <td className="num px-3 py-2.5 text-right">{brl(r.tax)}</td>
                    <td className="num px-3 py-2.5 text-right">{brl(r.ads)}</td>
                    <td className="num px-3 py-2.5 text-right">{brl(r.shipping)}</td>
                    <td className={cn("num px-3 py-2.5 text-right font-semibold", r.profit != null && r.profit < 0 ? "text-bad" : isBest ? "text-ok" : "")}>{brl(r.profit)}</td>
                    <td className={cn("num px-3 py-2.5 text-right", r.margin != null && r.margin < 0 && "text-bad")}>{pct(r.margin)}</td>
                    <td className="num px-5 py-2.5 text-right font-medium">{r.suggested == null ? (inp?.targetMarginPct != null ? "inviável" : "—") : brl(r.suggested)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={pending || !rows.length}
          onClick={() =>
            start(async () => {
              if (!inp) return;
              const r = await saveSimulation({ productName: product, sku, clientId: (clientId ?? target) || null, calc: inp });
              setMsg(r);
            })
          }
        >
          <Save className="h-4 w-4" /> {pending ? "Salvando…" : clientId ? "Salvar simulação no perfil do cliente" : "Salvar simulação"}
        </Button>
        {msg.error && <p className="text-xs text-bad">{msg.error}</p>}
        {msg.ok && <p className="text-xs text-ok">{msg.ok}</p>}
        <p className="text-[11px] text-muted-foreground">
          {byPrice ? "Destaque verde: maior lucro no preço informado." : "Destaque verde: menor preço que entrega a margem desejada."} Sem consulta de frete externo — use o campo de frete/custo fixo.
        </p>
      </div>
    </div>
  );
}
