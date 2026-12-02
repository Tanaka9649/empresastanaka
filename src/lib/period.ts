import { addDays, addMonths, currentMonth, formatDate, monthBounds, todayISO } from "@/lib/format";

export type Period = { from: string; to: string; prevFrom: string; prevTo: string; preset: string; label: string; days: number };

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000) + 1;
const valid = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Período dos relatórios: 7d, 30d (padrão), 90d, mes, mes_anterior ou personalizado (de/ate) */
export function parsePeriod(sp: { periodo?: string; de?: string; ate?: string }): Period {
  const today = todayISO();
  let from: string;
  let to = today;
  let preset = sp.periodo ?? "30d";
  let label: string;
  if (preset === "custom" && valid(sp.de) && valid(sp.ate) && sp.de! <= sp.ate!) {
    from = sp.de!;
    to = sp.ate!;
    label = `${formatDate(from)} a ${formatDate(to)}`;
  } else if (preset === "mes") {
    from = monthBounds(currentMonth()).start;
    label = "Este mês";
  } else if (preset === "mes_anterior") {
    const m = monthBounds(addMonths(currentMonth(), -1));
    from = m.start;
    to = m.end;
    label = "Mês anterior";
  } else if (preset === "7d") {
    from = addDays(today, -6);
    label = "Últimos 7 dias";
  } else if (preset === "90d") {
    from = addDays(today, -89);
    label = "Últimos 90 dias";
  } else {
    preset = "30d";
    from = addDays(today, -29);
    label = "Últimos 30 dias";
  }
  const days = daysBetween(from, to);
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(days - 1));
  return { from, to, prevFrom, prevTo, preset, label, days };
}

/** Lista de dias do período (para preencher dias sem dados nos gráficos) */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}
