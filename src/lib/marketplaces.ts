/**
 * Calculadora de taxas e margem dos marketplaces (Rasant) — sem dependências de servidor.
 *
 * Conta (por unidade, margem de contribuição; não entram despesas fixas):
 *   Sobra = Preço − Custo − Comissão − Tarifa fixa − Adicionais − Imposto − Anúncio − Frete
 *   Margem = Sobra ÷ Preço
 * Cada parcela é arredondada ao centavo, como os canais fazem no repasse.
 */

export type FeeTier = { upTo: number | null; pct: number; fixed: number };
export type ChannelFee = {
  channel: string;
  label: string;
  tiers: FeeTier[];
  minFee: number; // comissão mínima por item (Amazon)
  fixedCapPct?: number | null; // tarifa fixa limitada a X% do preço (Shopee: 50%)
  notes?: string | null;
  verifiedAt?: string | null; // quando alguém conferiu no painel do canal
};

export const CHANNEL_ORDER = ["shopee", "ml_classico", "ml_premium", "magalu", "amazon", "tiktok_shop"];

/** Canais em que a comissão depende da categoria: a tela deixa trocar o % na simulação */
export const CATEGORY_PCT_CHANNELS = ["ml_classico", "ml_premium", "magalu", "amazon"];

/** Referência pesquisada em 02/12/2026 (fontes públicas, não o painel do vendedor). Editável na tela de taxas. */
export const FEES_RESEARCHED_AT = "2026-12-02";
export const DEFAULT_FEES: ChannelFee[] = [
  {
    channel: "shopee",
    label: "Shopee",
    minFee: 0,
    fixedCapPct: 50,
    notes: "CNPJ e CPF até 450 pedidos/90 dias; R$ 4,50 desde 01/10/2026; frete grátis já incluso; taxa fixa no máx. metade do preço",
    tiers: [
      { upTo: 79.99, pct: 20, fixed: 4.5 },
      { upTo: 99.99, pct: 14, fixed: 16 },
      { upTo: 199.99, pct: 14, fixed: 20 },
      { upTo: null, pct: 14, fixed: 26 },
    ],
  },
  {
    channel: "ml_classico",
    label: "Mercado Livre Clássico",
    minFee: 0,
    notes: "Média 13% (10% a 14% conforme a categoria). Custo fixo só no Flex; Full/Coleta/Agência pagam envio por peso e preço",
    tiers: [{ upTo: null, pct: 13, fixed: 0 }],
  },
  {
    channel: "ml_premium",
    label: "Mercado Livre Premium",
    minFee: 0,
    notes: "Média 18% (15% a 19% conforme a categoria). Custo fixo só no Flex; Full/Coleta/Agência pagam envio por peso e preço",
    tiers: [{ upTo: null, pct: 18, fixed: 0 }],
  },
  {
    channel: "magalu",
    label: "Magalu",
    minFee: 0,
    notes: "18% de referência (varia por categoria; novos sellers 9,9% por 3 meses). R$ 5 por pedido acima de R$ 10",
    tiers: [
      { upTo: 9.99, pct: 18, fixed: 0 },
      { upTo: null, pct: 18, fixed: 5 },
    ],
  },
  {
    channel: "amazon",
    label: "Amazon",
    minFee: 1,
    notes: "15% nas demais categorias (10% a 15% por categoria); mínimo R$ 1 (R$ 2 em algumas). Plano Profissional",
    tiers: [{ upTo: null, pct: 15, fixed: 0 }],
  },
  {
    channel: "tiktok_shop",
    label: "TikTok Shop",
    minFee: 0,
    notes: "Desde 15/07/2026: 10% + R$ 4 abaixo de R$ 50; 6% + R$ 6 a partir de R$ 50",
    tiers: [
      { upTo: 49.99, pct: 10, fixed: 4 },
      { upTo: null, pct: 6, fixed: 6 },
    ],
  },
];

/** Custo fixo por unidade do Envios Flex (abaixo de R$ 79) — Central de Ajuda do ML via ViniEnsina, 01/11/2026 */
export const ML_FLEX_FIXED: { upTo: number | null; value: number }[] = [
  { upTo: 18.99, value: 6.25 },
  { upTo: 48.99, value: 6.65 },
  { upTo: 78.99, value: 7.75 },
  { upTo: null, value: 0 },
];

/**
 * Custo de envio do ML (Full, Coleta e Agência) — pacote de 0,3 a 0,5 kg, reputação verde, tabela de 24/08/2026
 * (ViniEnsina, conferida na Central de Ajuda em 01/11/2026). Abaixo de R$ 19: no máximo metade do preço.
 * Outros pesos e reputações: informar o valor à mão (simulador oficial do ML).
 */
export const ML_SHIPPING_REF: { upTo: number | null; value: number }[] = [
  { upTo: 18.99, value: 5.95 },
  { upTo: 48.99, value: 6.95 },
  { upTo: 78.99, value: 8.25 },
  { upTo: 99.99, value: 13.85 },
  { upTo: 119.99, value: 16.15 },
  { upTo: 149.99, value: 18.15 },
  { upTo: 199.99, value: 20.45 },
  { upTo: null, value: 23.25 },
];
export const ML_SHIPPING_REF_LABEL = "pacote de 0,3 a 0,5 kg, reputação verde";

export type MlLogistics = "mercado_envios" | "flex";

export type CalcInput = {
  cost: number; // custo do produto
  taxPct: number; // imposto sobre a venda (%)
  acosPct: number; // custo de anúncio (% do preço)
  price: number | null; // preço de venda informado
  targetMarginPct: number | null; // margem desejada (%)
  shipping: Record<string, number>; // frete pago pelo vendedor, por canal (R$)
  mlLogistics: MlLogistics; // Full/Coleta/Agência ou Flex
  mlShippingRef: boolean; // usar a tabela de referência do ML em vez do valor digitado
  categoryPct: Record<string, number | null>; // % da categoria (ML, Magalu, Amazon)
  shopeeCpf: boolean; // CPF com mais de 450 pedidos em 90 dias: + R$ 3 por item
  amazonIndividual: boolean; // plano Individual: + R$ 2 por item
  tiktokShippingProgram: boolean; // Programa de Taxas de Envio: + 6%, teto R$ 50
  tiktokAffiliatePct: number; // comissão paga ao criador/afiliado no TikTok Shop (% do preço)
};

export const DEFAULT_INPUT_OPTIONS: Omit<CalcInput, "cost" | "taxPct" | "acosPct" | "price" | "targetMarginPct"> = {
  shipping: {},
  mlLogistics: "mercado_envios",
  mlShippingRef: true,
  categoryPct: {},
  shopeeCpf: false,
  amazonIndividual: false,
  tiktokShippingProgram: true, // a maioria dos vendedores participa; desmarque na tela se não for o caso
  tiktokAffiliatePct: 0,
};

/** Aceita entradas antigas (frete único) e completa as opções que faltarem */
export function normalizeInput(v: Partial<CalcInput> & { shipping?: number | Record<string, number> }): CalcInput {
  const ship = typeof v.shipping === "number" ? Object.fromEntries(CHANNEL_ORDER.map((c) => [c, v.shipping as number])) : (v.shipping ?? {});
  return {
    ...DEFAULT_INPUT_OPTIONS,
    ...v,
    cost: Number(v.cost ?? 0),
    taxPct: Number(v.taxPct ?? 0),
    acosPct: Number(v.acosPct ?? 0),
    price: v.price ?? null,
    targetMarginPct: v.targetMarginPct ?? null,
    shipping: ship,
    mlShippingRef: typeof v.shipping === "number" ? false : (v.mlShippingRef ?? DEFAULT_INPUT_OPTIONS.mlShippingRef),
    categoryPct: v.categoryPct ?? {},
    tiktokAffiliatePct: Math.max(0, Number(v.tiktokAffiliatePct ?? 0)) || 0,
  };
}

export type Breakdown = {
  pct: number;
  commission: number;
  fixed: number;
  extras: number;
  extrasLabel: string[];
  shipping: number;
  shippingSource: "manual" | "tabela" | "incluso";
  tax: number;
  ads: number;
  fees: number; // comissão + fixa + adicionais
  profit: number;
  margin: number;
};

export type TierHint = { price: number; profit: number; gain: number; direction: "abaixo" | "acima" };

export type CalcRow = {
  channel: string;
  label: string;
  price: number | null;
  commissionPct: number;
  commission: number;
  fixed: number;
  extras: number;
  extrasLabel: string[];
  tax: number;
  ads: number;
  shipping: number;
  shippingSource: Breakdown["shippingSource"];
  profit: number | null;
  margin: number | null;
  suggested: number | null; // menor preço que bate a meta
  breakEven: number | null; // menor preço sem prejuízo
  hint: TierHint | null;
};

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const isML = (ch: string) => ch === "ml_classico" || ch === "ml_premium";
const sortTiers = <T extends { upTo: number | null }>(t: T[]) => [...t].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
const bandFor = <T extends { upTo: number | null }>(bands: T[], price: number) => {
  const s = sortTiers(bands);
  return s.find((t) => t.upTo == null || price <= t.upTo + 1e-9) ?? s[s.length - 1];
};

/** Todas as parcelas de custo do canal num preço */
export function breakdown(fee: ChannelFee, price: number, inp: CalcInput): Breakdown {
  const t = bandFor(fee.tiers, price);
  const catPct = CATEGORY_PCT_CHANNELS.includes(fee.channel) ? inp.categoryPct[fee.channel] : null;
  const pct = catPct != null && catPct >= 0 ? catPct : t.pct;
  const commission = r2(Math.max((price * pct) / 100, fee.minFee || 0));

  let fixed = t.fixed;
  if (isML(fee.channel) && inp.mlLogistics === "flex") fixed += bandFor(ML_FLEX_FIXED, price).value;
  if (fee.fixedCapPct != null && fee.fixedCapPct > 0) fixed = Math.min(fixed, (price * fee.fixedCapPct) / 100);
  fixed = r2(fixed);

  const extrasLabel: string[] = [];
  let extras = 0;
  if (fee.channel === "shopee" && inp.shopeeCpf) {
    extras += 3;
    extrasLabel.push("CPF + R$ 3");
  }
  if (fee.channel === "amazon" && inp.amazonIndividual) {
    extras += 2;
    extrasLabel.push("plano Individual + R$ 2");
  }
  if (fee.channel === "tiktok_shop" && inp.tiktokShippingProgram) {
    extras += r2(Math.min(price * 0.06, 50));
    extrasLabel.push("programa de frete 6%");
  }
  if (fee.channel === "tiktok_shop" && inp.tiktokAffiliatePct > 0) {
    extras += r2((price * inp.tiktokAffiliatePct) / 100);
    extrasLabel.push(`afiliado ${inp.tiktokAffiliatePct.toLocaleString("pt-BR")}%`);
  }
  extras = r2(extras);

  let shipping: number;
  let shippingSource: Breakdown["shippingSource"] = "manual";
  if (isML(fee.channel) && inp.mlLogistics === "mercado_envios" && inp.mlShippingRef) {
    const b = bandFor(ML_SHIPPING_REF, price);
    shipping = r2(b.upTo === 18.99 ? Math.min(b.value, price / 2) : b.value);
    shippingSource = "tabela";
  } else {
    shipping = r2(Math.max(0, inp.shipping[fee.channel] ?? 0));
    if (fee.channel === "shopee" && shipping === 0) shippingSource = "incluso";
  }

  const tax = r2((price * inp.taxPct) / 100);
  const ads = r2((price * inp.acosPct) / 100);
  const fees = r2(commission + fixed + extras);
  const profit = r2(price - inp.cost - fees - tax - ads - shipping);
  return { pct, commission, fixed, extras, extrasLabel, shipping, shippingSource, tax, ads, fees, profit, margin: price > 0 ? profit / price : 0 };
}

/** Preços em que alguma parcela muda de regra (faixas, tetos, mínimos) */
function breakpoints(fee: ChannelFee, inp: CalcInput): number[] {
  const b = new Set<number>();
  const add = (v: number | null | undefined) => {
    if (v != null && Number.isFinite(v) && v > 0) b.add(r2(v));
  };
  for (const t of fee.tiers) {
    add(t.upTo);
    if (fee.fixedCapPct) add((t.fixed * 100) / fee.fixedCapPct);
    if (fee.minFee && t.pct > 0) add((fee.minFee * 100) / t.pct);
  }
  const catPct = inp.categoryPct[fee.channel];
  if (fee.minFee && catPct) add((fee.minFee * 100) / catPct);
  if (isML(fee.channel)) {
    if (inp.mlLogistics === "flex") ML_FLEX_FIXED.forEach((x) => add(x.upTo));
    else if (inp.mlShippingRef) {
      ML_SHIPPING_REF.forEach((x) => add(x.upTo));
      add(ML_SHIPPING_REF[0].value * 2);
    }
  }
  if (fee.channel === "tiktok_shop" && inp.tiktokShippingProgram) add(50 / 0.06);
  return [...b].sort((x, y) => x - y);
}

const meets = (fee: ChannelFee, inp: CalcInput, price: number, m: number) => {
  const r = breakdown(fee, price, inp);
  return r.profit - m * price >= -1e-9;
};

/**
 * Menor preço (ao centavo) cuja sobra cobre a margem desejada.
 * A conta é feita faixa a faixa: dentro de cada faixa as taxas são lineares no preço, então o preço sai
 * direto; depois confere ao centavo (arredondamentos) e fica com o menor preço entre todas as faixas.
 * Não supõe que a sobra só cresce com o preço (ela cai nos degraus de taxa).
 */
export function suggestPrice(fee: ChannelFee, inp: CalcInput, marginPct: number, maxPrice = 100000): number | null {
  const m = marginPct / 100;
  const bps = breakpoints(fee, inp);
  const edges = [0, ...bps.filter((x) => x < maxPrice), maxPrice];
  let best: number | null = null;
  for (let i = 0; i < edges.length - 1; i++) {
    const lo = edges[i];
    const hi = edges[i + 1];
    const first = r2(Math.floor(lo * 100 + 1e-6) / 100 + 0.01); // primeiro centavo da faixa
    if (first > hi + 1e-9) continue;
    if (best != null && first >= best) break;
    // Coeficientes lineares das taxas nessa faixa (medidos em dois pontos internos)
    const p1 = first;
    const p2 = Math.max(first, r2(hi - 0.01));
    const c = (p: number) => {
      const r = breakdown(fee, p, { ...inp, taxPct: 0, acosPct: 0 });
      return r.fees + r.shipping;
    };
    const slope = p2 > p1 ? (c(p2) - c(p1)) / (p2 - p1) : 0;
    const intercept = c(p1) - slope * p1;
    const denom = 1 - slope - inp.taxPct / 100 - inp.acosPct / 100 - m;
    let start: number;
    if (denom <= 0) {
      // nessa faixa a sobra não cresce com o preço: só o primeiro centavo pode servir
      if (!meets(fee, inp, first, m)) continue;
      start = first;
    } else {
      const pStar = (inp.cost + intercept) / denom;
      if (pStar > hi + 0.05) continue;
      start = Math.max(first, r2(Math.ceil(pStar * 100 - 1e-6) / 100 - 0.1));
    }
    for (let p = start, n = 0; p <= hi + 1e-9 && n < 400; p = r2(p + 0.01), n++) {
      if (meets(fee, inp, p, m)) {
        if (best == null || p < best) best = p;
        break;
      }
    }
  }
  return best;
}

/** Aviso de faixa: um preço até 15% acima ou abaixo que deixa mais dinheiro por venda */
export function tierHint(fee: ChannelFee, inp: CalcInput, price: number): TierHint | null {
  const cur = breakdown(fee, price, inp).profit;
  let best: TierHint | null = null;
  for (const b of breakpoints(fee, inp)) {
    for (const p of [b, r2(b + 0.01)]) {
      if (p <= 0 || Math.abs(p - price) < 0.005 || p < price * 0.85 || p > price * 1.15) continue;
      const profit = breakdown(fee, p, inp).profit;
      const gain = r2(profit - cur);
      if (gain >= 0.5 && (!best || gain > best.gain)) best = { price: p, profit, gain, direction: p < price ? "abaixo" : "acima" };
    }
  }
  return best;
}

export function calculate(fees: ChannelFee[], inpRaw: CalcInput): CalcRow[] {
  const inp = normalizeInput(inpRaw);
  return fees.map((fee) => {
    const suggested = inp.targetMarginPct != null ? suggestPrice(fee, inp, inp.targetMarginPct) : null;
    const breakEven = suggestPrice(fee, inp, 0);
    const price = inp.price ?? suggested;
    const base = { channel: fee.channel, label: fee.label, suggested, breakEven };
    if (price == null || price <= 0) {
      return { ...base, price: null, commissionPct: fee.tiers[0]?.pct ?? 0, commission: 0, fixed: 0, extras: 0, extrasLabel: [], tax: 0, ads: 0, shipping: 0, shippingSource: "manual", profit: null, margin: null, hint: null };
    }
    const b = breakdown(fee, price, inp);
    return {
      ...base,
      price,
      commissionPct: b.pct,
      commission: b.commission,
      fixed: b.fixed,
      extras: b.extras,
      extrasLabel: b.extrasLabel,
      tax: b.tax,
      ads: b.ads,
      shipping: b.shipping,
      shippingSource: b.shippingSource,
      profit: b.profit,
      margin: b.margin,
      hint: inp.price != null ? tierHint(fee, inp, price) : null,
    };
  });
}

/** Canal mais rentável: maior sobra em reais (com preço informado) ou menor preço que bate a meta */
export function bestChannel(rows: CalcRow[], byPrice: boolean): string | null {
  const valid = rows.filter((r) => (byPrice ? r.profit != null : r.suggested != null));
  if (!valid.length) return null;
  return byPrice
    ? valid.reduce((a, b) => ((b.profit ?? -Infinity) > (a.profit ?? -Infinity) ? b : a)).channel
    : valid.reduce((a, b) => ((b.suggested ?? Infinity) < (a.suggested ?? Infinity) ? b : a)).channel;
}
