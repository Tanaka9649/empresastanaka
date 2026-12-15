/**
 * Lê o nome do arquivo do Drive.
 *   "Vídeo Reforma tributária 18.12 18h.mp4"   → papel "principal", título "Reforma tributária", 18/12 18:00
 *   "Viral Reforma tributária 18.12 18h.mp4"   → papel "viral"
 *   "react Reforma tributária 18.12 18h30.mp4" → papel "reacao"
 * Data/hora são de Brasília; o ano é a próxima ocorrência futura (a partir de `agora`).
 */
export type Papel = "principal" | "viral" | "reacao" | "inicio" | "meio" | "fim";
export type NomeLido = { papel: Papel; titulo: string; chave: string; agendado: Date | null };

const PREFIXOS: [RegExp, Papel][] = [
  [/^viral\b/i, "viral"],
  [/^in[ií]cio\b/i, "inicio"],
  [/^meio\b/i, "meio"],
  [/^(fim|final|encerramento)\b/i, "fim"],
  [/^re(act|a[cç][aã]o)\b/i, "reacao"],
  [/^(v[ií]deo|corte|cortes|not[ií]cia|live|palestra)\b/i, "principal"],
];

export function lerNome(nomeArquivo: string, agora = new Date()): NomeLido {
  // tira extensão e a numeração de cópias do Windows/Drive: "… (1)", "… (2)"
  let s = nomeArquivo.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_]+/g, " ").replace(/\s*\(\d{1,3}\)\s*$/, "").replace(/\s+/g, " ").trim();
  let papel: Papel = "principal";
  for (const [re, p] of PREFIXOS) {
    if (re.test(s)) {
      papel = p;
      // "Viral 2 Reforma…" / "Viral 2 - Reforma…": o número só diferencia os arquivos
      s = s.replace(re, "").trim().replace(/^\d{1,3}\s*[-–.)]?\s+/, "");
      break;
    }
  }
  let agendado: Date | null = null;
  const m = s.match(/(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?\s*(?:[àa]s\s*)?(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*$/i);
  if (m) {
    const dia = +m[1], mes = +m[2], hora = +m[4], min = m[5] ? +m[5] : 0;
    if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12 && hora <= 23 && min <= 59) {
      const anoAtual = +agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo", year: "numeric" });
      const fixo = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null;
      const montar = (ano: number) => new Date(Date.UTC(ano, mes - 1, dia, hora + 3, min)); // Brasília = UTC-3
      let d = montar(fixo ?? anoAtual);
      if (!fixo && d.getTime() < agora.getTime() - 24 * 3600 * 1000) d = montar(anoAtual + 1);
      agendado = d;
      s = s.slice(0, m.index).trim();
    }
  }
  const titulo = s.replace(/[-–·,]+$/, "").trim() || "Sem título";
  const chave = titulo.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim() + (agendado ? `|${agendado.toISOString()}` : "");
  return { papel, titulo, chave, agendado };
}
