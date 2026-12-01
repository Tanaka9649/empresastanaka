/** Aceita "1500.50", "1.500,50" ou "1500,5" e devolve número */
export function parseMoney(v: string): number {
  const s = v.trim().replace(/[R$\s]/g, "");
  if (s === "") return NaN;
  return s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
}
