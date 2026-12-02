/** Calculadora de taxas e margem dos marketplaces (Rasant) — sem dependências de servidor */

export type FeeTier = { upTo: number | null; pct: number; fixed: number };
export type ChannelFee = { channel: string; label: string; tiers: FeeTier[]; minFee: number; notes?: string | null };

export const CHANNEL_ORDER = ["shopee", "ml_classico", "ml_premium", "magalu", "amazon", "tiktok_shop"];

/** Valores de referência (out/2026). Editáveis na tela da calculadora. */
export const DEFAULT_FEES: ChannelFee[] = [
  { channel: "shopee", label: "Shopee", minFee: 0, notes: "Vendedor CNPJ, tabela desde 01/10/2026", tiers: [{ upTo: 79.99, pct: 20, fixed: 4.5 }, { upTo: 99.99, pct: 14, fixed: 16 }, { upTo: 199.99, pct: 14, fixed: 20 }, { upTo: null, pct: 14, fixed: 26 }] },
  { channel: "ml_classico", label: "Mercado Livre Clássico", minFee: 0, notes: "Comissão de 10% a 14% conforme categoria; custo por unidade abaixo de R$ 79 varia por peso", tiers: [{ upTo: 78.99, pct: 12, fixed: 6.5 }, { upTo: null, pct: 12, fixed: 0 }] },
  { channel: "ml_premium", label: "Mercado Livre Premium", minFee: 0, notes: "Comissão de 15% a 19% conforme categoria; custo por unidade abaixo de R$ 79 varia por peso", tiers: [{ upTo: 78.99, pct: 17, fixed: 6.5 }, { upTo: null, pct: 17, fixed: 0 }] },
  { channel: "magalu", label: "Magalu", minFee: 0, notes: "Comissão por categoria e faturamento; R$ 5 por venda acima de R$ 10", tiers: [{ upTo: 9.99, pct: 14.8, fixed: 0 }, { upTo: null, pct: 14.8, fixed: 5 }] },
  { channel: "amazon", label: "Amazon", minFee: 1, notes: "Comissão de 10% a 15% por categoria, mínimo R$ 1 por item (plano Profissional)", tiers: [{ upTo: null, pct: 13, fixed: 0 }] },
  { channel: "tiktok_shop", label: "TikTok Shop", minFee: 0, notes: "Tabela desde 15/07/2026", tiers: [{ upTo: 49.99, pct: 10, fixed: 4 }, { upTo: null, pct: 6, fixed: 6 }] },
];

export type CalcInput = {
  cost: number; // custo do produto
  taxPct: number; // imposto sobre a venda (%)
  shipping: number; // frete / custo fixo por venda (R$)
  acosPct: number; // custo de anúncio (% do preço)
  price: number | null; // preço de venda informado
  targetMarginPct: number | null; // margem líquida desejada (%)
};

export type CalcRow = {
  channel: string;
  label: string;
  price: number | null;
  commissionPct: number;
  commission: number;
  fixed: number;
  tax: number;
  ads: number;
  shipping: number;
  profit: number | null;
  margin: number | null;
  suggested: number | null;
};

function tierFor(tiers: FeeTier[], price: number) {
  const sorted = [...tiers].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
  return sorted.find((t) => t.upTo == null || price <= t.upTo) ?? sorted[sorted.length - 1];
}

function costsAt(fee: ChannelFee, price: number, inp: CalcInput) {
  const t = tierFor(fee.tiers, price);
  const commission = Math.max((price * t.pct) / 100, fee.minFee || 0);
  const tax = (price * inp.taxPct) / 100;
  const ads = (price * inp.acosPct) / 100;
  const profit = price - inp.cost - commission - t.fixed - tax - ads - inp.shipping;
  return { pct: t.pct, commission, fixed: t.fixed, tax, ads, profit, margin: price > 0 ? profit / price : null };
}

/** Menor preço que entrega a margem desejada, respeitando as faixas de taxa */
export function suggestPrice(fee: ChannelFee, inp: CalcInput, marginPct: number): number | null {
  const m = marginPct / 100;
  const sorted = [...fee.tiers].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
  const candidates: number[] = [];
  let lo = 0;
  for (const t of sorted) {
    const hi = t.upTo ?? Infinity;
    const base = 1 - t.pct / 100 - inp.taxPct / 100 - inp.acosPct / 100 - m;
    if (base > 0) {
      const p = (inp.cost + t.fixed + inp.shipping) / base;
      if (p > lo && p <= hi && (p * t.pct) / 100 >= (fee.minFee || 0)) candidates.push(p);
    }
    if (fee.minFee) {
      const base2 = 1 - inp.taxPct / 100 - inp.acosPct / 100 - m;
      if (base2 > 0) {
        const p2 = (inp.cost + t.fixed + inp.shipping + fee.minFee) / base2;
        if (p2 > lo && p2 <= hi && (p2 * t.pct) / 100 < fee.minFee) candidates.push(p2);
      }
    }
    lo = hi;
  }
  if (!candidates.length) return null;
  return Math.ceil(Math.min(...candidates) * 100) / 100;
}

export function calculate(fees: ChannelFee[], inp: CalcInput): CalcRow[] {
  return fees.map((fee) => {
    const suggested = inp.targetMarginPct != null ? suggestPrice(fee, inp, inp.targetMarginPct) : null;
    const price = inp.price ?? suggested;
    if (price == null || price <= 0) {
      return { channel: fee.channel, label: fee.label, price: null, commissionPct: fee.tiers[0]?.pct ?? 0, commission: 0, fixed: 0, tax: 0, ads: 0, shipping: inp.shipping, profit: null, margin: null, suggested };
    }
    const c = costsAt(fee, price, inp);
    return { channel: fee.channel, label: fee.label, price, commissionPct: c.pct, commission: c.commission, fixed: c.fixed, tax: c.tax, ads: c.ads, shipping: inp.shipping, profit: c.profit, margin: c.margin, suggested };
  });
}

/** Canal mais rentável: maior lucro (com preço informado) ou menor preço sugerido (só com margem) */
export function bestChannel(rows: CalcRow[], byPrice: boolean): string | null {
  const valid = rows.filter((r) => (byPrice ? r.profit != null : r.suggested != null));
  if (!valid.length) return null;
  return byPrice
    ? valid.reduce((a, b) => ((b.profit ?? -Infinity) > (a.profit ?? -Infinity) ? b : a)).channel
    : valid.reduce((a, b) => ((b.suggested ?? Infinity) < (a.suggested ?? Infinity) ? b : a)).channel;
}
