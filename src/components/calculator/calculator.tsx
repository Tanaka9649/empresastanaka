"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, Lightbulb, Save, Trophy } from "lucide-react";
import { saveSimulation } from "@/app/actions/marketplace";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { ML_SHIPPING_REF_LABEL, bestChannel, calculate, type CalcInput, type ChannelFee, type MlLogistics } from "@/lib/marketplaces";
import { cn } from "@/lib/utils";

const brl = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const pct2 = (v: number | null) => (v == null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}%`);
const parse = (s: string) => {
  const t = s.trim().replace(/[R$\s%]/g, "");
  if (!t) return null;
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Number.isFinite(n) ? n : null;
};

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-xs">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 accent-[var(--brand)]" />
      <span>{children}</span>
    </label>
  );
}

function ChannelBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5 rounded-md border border-border p-3">
      <p className="text-xs font-semibold">{title}</p>
      {children}
    </div>
  );
}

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
  const [acos, setAcos] = useState("");
  const [price, setPrice] = useState("");
  const [margin, setMargin] = useState("20");
  const [target, setTarget] = useState<string>(clientId ?? "");
  // Logística, frete e categoria por canal
  const [ship, setShip] = useState<Record<string, string>>({});
  const [mlLog, setMlLog] = useState<MlLogistics>("mercado_envios");
  const [mlRef, setMlRef] = useState(true);
  const [cat, setCat] = useState<Record<string, string>>({});
  const [shopeeCpf, setShopeeCpf] = useState(false);
  const [amazonInd, setAmazonInd] = useState(false);
  const [tiktokShip, setTiktokShip] = useState(true);
  const [tiktokAff, setTiktokAff] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();

  const feeOf = (ch: string) => fees.find((f) => f.channel === ch);
  const setS = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setShip((s) => ({ ...s, [k]: e.target.value }));
  const setC = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setCat((s) => ({ ...s, [k]: e.target.value }));

  const inp: CalcInput | null = useMemo(() => {
    const c = parse(cost);
    if (c == null || c < 0) return null;
    const ml = parse(ship.ml ?? "") ?? 0;
    return {
      cost: c,
      taxPct: parse(tax) ?? 0,
      acosPct: parse(acos) ?? 0,
      price: parse(price),
      targetMarginPct: parse(margin),
      shipping: {
        shopee: parse(ship.shopee ?? "") ?? 0,
        ml_classico: ml,
        ml_premium: ml,
        magalu: parse(ship.magalu ?? "") ?? 0,
        amazon: parse(ship.amazon ?? "") ?? 0,
        tiktok_shop: parse(ship.tiktok_shop ?? "") ?? 0,
      },
      mlLogistics: mlLog,
      mlShippingRef: mlLog === "mercado_envios" && mlRef,
      categoryPct: Object.fromEntries(Object.entries(cat).map(([k, v]) => [k, parse(v)])),
      shopeeCpf,
      amazonIndividual: amazonInd,
      tiktokShippingProgram: tiktokShip,
      tiktokAffiliatePct: parse(tiktokAff) ?? 0,
    };
  }, [cost, tax, acos, price, margin, ship, mlLog, mlRef, cat, shopeeCpf, amazonInd, tiktokShip, tiktokAff]);

  const rows = useMemo(() => (inp && (inp.price != null || inp.targetMarginPct != null) ? calculate(fees, inp) : []), [fees, inp]);
  const byPrice = inp?.price != null;
  const best = rows.length ? bestChannel(rows, byPrice) : null;
  const allLoss = byPrice && rows.length > 0 && rows.every((r) => (r.profit ?? 0) < 0);
  const goal = inp?.targetMarginPct != null ? inp.targetMarginPct / 100 : 0;
  const unverified = fees.filter((f) => !f.verifiedAt).map((f) => f.label);
  const hints = rows.filter((r) => r.hint);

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
        <Field label="Custo de anúncio — ACOS (%)">
          <Input value={acos} onChange={(e) => setAcos(e.target.value)} inputMode="decimal" placeholder="Opcional" />
        </Field>
        <Field label="Margem desejada (%)">
          <Input value={margin} onChange={(e) => setMargin(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Preço de venda (R$)" className="md:col-span-4">
          <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="Deixe vazio para calcular o preço pela margem" />
        </Field>
      </div>

      <details open className="rounded-lg border border-border">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Frete, logística e categoria por canal</summary>
        <div className="grid gap-3 border-t border-border p-4 md:grid-cols-2 xl:grid-cols-3">
          <ChannelBox title="Shopee">
            <p className="text-[11px] text-muted-foreground">O frete grátis já está dentro da comissão.</p>
            <Field label="Outro custo de envio por venda (R$)">
              <Input value={ship.shopee ?? ""} onChange={setS("shopee")} inputMode="decimal" placeholder="0,00" />
            </Field>
            <Check checked={shopeeCpf} onChange={setShopeeCpf}>
              Vendedor CPF com mais de 450 pedidos em 90 dias (+ R$ 3 por item)
            </Check>
          </ChannelBox>

          <ChannelBox title="Mercado Livre (Clássico e Premium)">
            <Field label="Logística">
              <Select value={mlLog} onChange={(e) => setMlLog(e.target.value as MlLogistics)}>
                <option value="mercado_envios">Full, Coleta ou Agência (paga envio em toda venda)</option>
                <option value="flex">Envios Flex / entrega própria (custo fixo abaixo de R$ 79)</option>
              </Select>
            </Field>
            {mlLog === "mercado_envios" && (
              <Check checked={mlRef} onChange={setMlRef}>
                Usar a tabela de envio de referência ({ML_SHIPPING_REF_LABEL}). Desmarque para digitar o valor do simulador do ML.
              </Check>
            )}
            {!(mlLog === "mercado_envios" && mlRef) && (
              <Field label={mlLog === "flex" ? "Custo da sua entrega por venda (R$)" : "Custo de envio do seu produto (R$)"}>
                <Input value={ship.ml ?? ""} onChange={setS("ml")} inputMode="decimal" placeholder="0,00" />
              </Field>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Field label="% Clássico da categoria">
                <Input value={cat.ml_classico ?? ""} onChange={setC("ml_classico")} inputMode="decimal" placeholder={`${feeOf("ml_classico")?.tiers[0]?.pct ?? 13} (média)`} />
              </Field>
              <Field label="% Premium da categoria">
                <Input value={cat.ml_premium ?? ""} onChange={setC("ml_premium")} inputMode="decimal" placeholder={`${feeOf("ml_premium")?.tiers[0]?.pct ?? 18} (média)`} />
              </Field>
            </div>
          </ChannelBox>

          <ChannelBox title="Magalu">
            <Field label="Frete pago pelo vendedor (R$)">
              <Input value={ship.magalu ?? ""} onChange={setS("magalu")} inputMode="decimal" placeholder="0,00" />
            </Field>
            <Field label="% da categoria">
              <Input value={cat.magalu ?? ""} onChange={setC("magalu")} inputMode="decimal" placeholder={`${feeOf("magalu")?.tiers.at(-1)?.pct ?? 18} (referência)`} />
            </Field>
          </ChannelBox>

          <ChannelBox title="Amazon">
            <Field label="Tarifa de logística DBA/FBA ou frete (R$)">
              <Input value={ship.amazon ?? ""} onChange={setS("amazon")} inputMode="decimal" placeholder="0,00" />
            </Field>
            <Field label="% da categoria">
              <Input value={cat.amazon ?? ""} onChange={setC("amazon")} inputMode="decimal" placeholder={`${feeOf("amazon")?.tiers[0]?.pct ?? 15} (demais categorias)`} />
            </Field>
            <Check checked={amazonInd} onChange={setAmazonInd}>
              Plano Individual (+ R$ 2 por item)
            </Check>
          </ChannelBox>

          <ChannelBox title="TikTok Shop">
            <Field label="Frete pago pelo vendedor (R$)">
              <Input value={ship.tiktok_shop ?? ""} onChange={setS("tiktok_shop")} inputMode="decimal" placeholder="0,00" />
            </Field>
            <Field label="Comissão de afiliado/criador (%)">
              <Input value={tiktokAff} onChange={(e) => setTiktokAff(e.target.value)} inputMode="decimal" placeholder="0 — sem afiliado" />
            </Field>
            <Check checked={tiktokShip} onChange={setTiktokShip}>
              Programa de Taxas de Envio (+ 6% do preço, até R$ 50). Vem marcado porque a maioria dos vendedores participa.
            </Check>
          </ChannelBox>
        </div>
      </details>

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
                <th className="px-3 py-2 text-right font-medium">Adicionais</th>
                <th className="px-3 py-2 text-right font-medium">Imposto</th>
                <th className="px-3 py-2 text-right font-medium">Anúncio</th>
                <th className="px-3 py-2 text-right font-medium">Frete</th>
                <th className="px-3 py-2 text-right font-medium">Sobra</th>
                <th className="px-3 py-2 text-right font-medium">Margem</th>
                <th className="px-3 py-2 text-right font-medium">Preço p/ {inp?.targetMarginPct != null ? `${inp.targetMarginPct.toLocaleString("pt-BR")}%` : "meta"}</th>
                <th className="px-5 py-2 text-right font-medium">Sem prejuízo a partir de</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const isBest = r.channel === best;
                const tone = r.margin == null ? "" : r.margin < 0 ? "text-bad" : r.margin + 1e-9 >= goal ? "text-ok" : "text-warn";
                return (
                  <tr key={r.channel} className={cn(isBest && (allLoss ? "bg-warn/10" : "bg-ok/10"))}>
                    <td className="px-5 py-2.5 font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        {isBest && <Trophy className={cn("h-3.5 w-3.5", allLoss ? "text-warn" : "text-ok")} aria-hidden />}
                        {r.label}
                      </span>
                      {isBest && <span className={cn("block text-[10px] font-semibold uppercase tracking-wide", allLoss ? "text-warn" : "text-ok")}>{allLoss ? "Menor prejuízo" : byPrice ? "Melhor margem" : "Menor preço na meta"}</span>}
                    </td>
                    <td className="num px-3 py-2.5 text-right">{brl(r.price)}</td>
                    <td className="num px-3 py-2.5 text-right">
                      {brl(r.commission)} <span className="text-[11px] text-muted-foreground">({r.commissionPct.toLocaleString("pt-BR")}%)</span>
                    </td>
                    <td className="num px-3 py-2.5 text-right">{brl(r.fixed)}</td>
                    <td className="num px-3 py-2.5 text-right" title={r.extrasLabel.join(", ")}>
                      {r.extras ? brl(r.extras) : "—"}
                    </td>
                    <td className="num px-3 py-2.5 text-right">{brl(r.tax)}</td>
                    <td className="num px-3 py-2.5 text-right">{r.ads ? brl(r.ads) : "—"}</td>
                    <td className="num px-3 py-2.5 text-right">
                      {r.shippingSource === "incluso" ? <span className="text-[11px] text-muted-foreground">incluso</span> : brl(r.shipping)}
                      {r.shippingSource === "tabela" && <span className="block text-[10px] text-muted-foreground">tabela ref.</span>}
                    </td>
                    <td className={cn("num px-3 py-2.5 text-right font-semibold", tone)}>{brl(r.profit)}</td>
                    <td className={cn("num px-3 py-2.5 text-right font-medium", tone)}>{pct2(r.margin)}</td>
                    <td className="num px-3 py-2.5 text-right font-medium">{r.suggested == null ? (inp?.targetMarginPct != null ? "inviável" : "—") : brl(r.suggested)}</td>
                    <td className="num px-5 py-2.5 text-right text-muted-foreground">{brl(r.breakEven)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {hints.length > 0 && (
        <ul className="space-y-1.5 rounded-md border border-brand/30 bg-brand-soft px-4 py-3 text-xs">
          {hints.map((r) => (
            <li key={r.channel} className="flex items-start gap-2">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
              <span>
                <strong>{r.label}:</strong> {r.hint!.direction === "abaixo" ? "baixando" : "subindo"} para {brl(r.hint!.price)} a sobra vai a {brl(r.hint!.profit)} (+{brl(r.hint!.gain)} por venda), por causa da troca de faixa de taxa.
              </span>
            </li>
          ))}
        </ul>
      )}

      {unverified.length > 0 && (
        <p className="flex items-start gap-2 text-[11px] text-muted-foreground">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
          Taxas de referência pública, ainda não conferidas no painel do canal: {unverified.join(", ")}. Confira com o primeiro cliente e marque na tela de taxas.
        </p>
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
          Margem de contribuição por unidade (sem despesas fixas). Verde: na meta ou acima · amarelo: entre zero e a meta · vermelho: prejuízo.
        </p>
      </div>
    </div>
  );
}
