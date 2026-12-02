import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FEES, DEFAULT_INPUT_OPTIONS, breakdown, calculate, suggestPrice, tierHint, type CalcInput } from "../src/lib/marketplaces";

const fee = (ch: string) => DEFAULT_FEES.find((f) => f.channel === ch)!;
const base = (over: Partial<CalcInput> = {}): CalcInput => ({ ...DEFAULT_INPUT_OPTIONS, cost: 100, taxPct: 6, acosPct: 0, price: 199.9, targetMarginPct: 20, ...over });

test("caso de referência: custo 100, preço 199,90, imposto 6%, sem frete", () => {
  const inp = base({ mlShippingRef: false, tiktokShippingProgram: false });
  const got = Object.fromEntries(calculate(DEFAULT_FEES, inp).map((r) => [r.channel, r]));
  assert.equal(+(got.shopee.commission + got.shopee.fixed).toFixed(2), 47.99);
  assert.equal(got.shopee.profit, 39.92);
  assert.equal(got.shopee.suggested, 210); // a R$ 199,99 falta 1 centavo; de R$ 200 em diante a fixa vai a R$ 26
  assert.equal(got.ml_classico.commission, 25.99);
  assert.equal(got.ml_classico.profit, 61.92);
  assert.equal(got.ml_classico.suggested, 163.94);
  assert.equal(got.amazon.profit, 57.92);
  assert.equal(got.amazon.suggested, 169.49);
  assert.equal(+(got.magalu.commission + got.magalu.fixed).toFixed(2), 40.98);
  assert.equal(got.magalu.suggested, 187.5);
  assert.equal(got.tiktok_shop.profit, 69.92);
  assert.equal(got.tiktok_shop.suggested, 155.88);
});

test("frete do ML pela tabela de referência entra na conta", () => {
  const r = breakdown(fee("ml_classico"), 199.9, base());
  assert.equal(r.shipping, 20.45);
  assert.equal(r.profit, 41.47);
  assert.equal(breakdown(fee("ml_classico"), 10, base()).shipping, 5); // abaixo de R$ 19: no máximo metade do preço
});

test("Flex do ML cobra custo fixo abaixo de R$ 79 e nada acima", () => {
  const inp = base({ mlLogistics: "flex" });
  assert.equal(breakdown(fee("ml_premium"), 30, inp).fixed, 6.65);
  assert.equal(breakdown(fee("ml_premium"), 79, inp).fixed, 0);
});

test("Shopee: taxa fixa limitada a metade do preço e adicional de CPF", () => {
  assert.equal(breakdown(fee("shopee"), 8, base()).fixed, 4);
  assert.equal(breakdown(fee("shopee"), 50, base({ shopeeCpf: true })).extras, 3);
});

test("Amazon: comissão mínima e plano Individual; TikTok: programa de frete com teto", () => {
  assert.equal(breakdown(fee("amazon"), 5, base()).commission, 1);
  assert.equal(breakdown(fee("amazon"), 50, base({ amazonIndividual: true })).extras, 2);
  assert.equal(breakdown(fee("tiktok_shop"), 100, base({ tiktokShippingProgram: true })).extras, 6);
  assert.equal(breakdown(fee("tiktok_shop"), 2000, base({ tiktokShippingProgram: true })).extras, 50);
});

test("TikTok: programa de frete ligado por padrão e comissão de afiliado", () => {
  assert.equal(DEFAULT_INPUT_OPTIONS.tiktokShippingProgram, true);
  const r = breakdown(fee("tiktok_shop"), 199.9, base({ tiktokAffiliatePct: 10 }));
  assert.equal(r.extras, 31.98); // 6% programa (11,99) + 10% afiliado (19,99)
  assert.equal(r.profit, 37.94);
});

test("% da categoria substitui a média", () => {
  assert.equal(breakdown(fee("ml_classico"), 100, base({ categoryPct: { ml_classico: 11 } })).commission, 11);
});

test("dica de faixa avisa nos dois sentidos", () => {
  const down = tierHint(fee("shopee"), base({ cost: 40, taxPct: 0 }), 80);
  assert.deepEqual([down?.price, down?.direction], [79.99, "abaixo"]);
  const up = tierHint(fee("tiktok_shop"), base({ cost: 20, taxPct: 0 }), 48);
  assert.equal(up?.direction, "acima");
});

test("preço para a meta = menor preço achado centavo a centavo", () => {
  const variants: Partial<CalcInput>[] = [{ mlShippingRef: false }, { mlShippingRef: true, shopeeCpf: true, tiktokShippingProgram: true, amazonIndividual: true, tiktokAffiliatePct: 12 }, { mlLogistics: "flex", acosPct: 5, tiktokShippingProgram: false }];
  let checked = 0;
  for (const v of variants)
    for (const f of DEFAULT_FEES)
      for (const cost of [3, 5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 80, 100, 150])
        for (const meta of [0, 10, 20, 30]) {
          const inp = base({ ...v, cost, price: null, targetMarginPct: meta });
          const got = suggestPrice(f, inp, meta);
          let brute: number | null = null;
          for (let c = 1; c <= 120000; c++) {
            const p = c / 100;
            const b = breakdown(f, p, inp);
            if (b.profit - (meta / 100) * p >= -1e-9) {
              brute = p;
              break;
            }
          }
          assert.equal(got, brute, `${f.label} custo ${cost} meta ${meta}% ${JSON.stringify(v)}`);
          checked++;
        }
  assert.equal(checked, 3 * 6 * 14 * 4);
});
