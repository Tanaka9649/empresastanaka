// Worker do Farol PIER7 — roda no PC, pega vídeos da esteira, transcreve (Whisper), edita (Remotion) e devolve.
import "dotenv/config";
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition, ensureBrowser } from "@remotion/renderer";
import { upload } from "@vercel/blob/client";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FAROL = (process.env.FAROL_URL || "https://empresastanaka.vercel.app").replace(/\/$/, "");
const TOKEN = process.env.WORKER_TOKEN || "";
const PYTHON = process.env.PYTHON || (process.platform === "win32" ? "python" : "python3");
const MODELO = process.env.WHISPER_MODEL || "small";
const INTERVALO = Number(process.env.INTERVALO_SEG || 30) * 1000;
const TRAB = path.join(RAIZ, "trabalho");
const NOTA_MIN = 7;

if (!TOKEN) {
  console.error("Falta WORKER_TOKEN no arquivo .env");
  process.exit(1);
}
fs.mkdirSync(TRAB, { recursive: true });

const log = (...a) => console.log(new Date().toLocaleTimeString("pt-BR"), ...a);

async function farol(acao, body) {
  const r = await fetch(`${FAROL}/api/esteira/worker/${acao}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-worker-token": TOKEN },
    body: JSON.stringify(body ?? {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(`Farol ${acao}: ${j.error || r.status}`);
  return j;
}

function rodar(cmd, args) {
  return new Promise((ok, falha) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let err = "";
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", falha);
    p.on("close", (c) => (c === 0 ? ok(out) : falha(new Error(`${cmd} saiu com ${c}: ${err.slice(-400)}`))));
  });
}

async function duracao(arq) {
  const out = await rodar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", arq]);
  return Number(out.trim()) || 0;
}

async function baixarDrive(fonte, token) {
  const ext = path.extname(fonte.nome) || ".mp4";
  const destino = path.join(TRAB, `${fonte.drive_id}${ext}`);
  if (fs.existsSync(destino) && fs.statSync(destino).size > 0) return destino;
  log("baixando", fonte.nome);
  const r = await fetch(`${process.env.DRIVE_BASE || "https://www.googleapis.com/drive/v3/files"}/${fonte.drive_id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Drive ${r.status} ao baixar ${fonte.nome}`);
  const tmp = destino + ".part";
  await fsp.writeFile(tmp, Buffer.from(await r.arrayBuffer()));
  await fsp.rename(tmp, destino);
  return destino;
}

async function baixarUrl(url, nome) {
  const destino = path.join(TRAB, nome);
  if (fs.existsSync(destino)) return destino;
  const r = await fetch(url);
  if (!r.ok) return null;
  await fsp.writeFile(destino, Buffer.from(await r.arrayBuffer()));
  return destino;
}

async function transcrever(videoArq, chave) {
  const json = path.join(TRAB, `${chave}.palavras.json`);
  if (fs.existsSync(json)) return JSON.parse(await fsp.readFile(json, "utf8"));
  const wav = path.join(TRAB, `${chave}.wav`);
  log("extraindo áudio");
  await rodar("ffmpeg", ["-y", "-i", videoArq, "-vn", "-ac", "1", "-ar", "16000", wav]);
  log(`transcrevendo (Whisper ${MODELO}) — pode demorar em vídeos longos`);
  await rodar(PYTHON, [path.join(RAIZ, "transcrever.py"), wav, json, MODELO]);
  await fsp.rm(wav, { force: true });
  return JSON.parse(await fsp.readFile(json, "utf8"));
}

/** Junta palavras em frases (para a IA ler) */
function segmentos(palavras) {
  const out = [];
  let cur = null;
  for (const p of palavras) {
    if (!cur || p.ini - cur.fim > 0.8 || cur.fim - cur.ini > 12 || /[.!?]$/.test(cur.t)) {
      if (cur) out.push(cur);
      cur = { ini: p.ini, fim: p.fim, t: p.t };
    } else {
      cur.fim = p.fim;
      cur.t += " " + p.t;
    }
  }
  if (cur) out.push(cur);
  return out;
}

const recorte = (palavras, ini, fim) => palavras.filter((p) => p.ini >= ini - 0.05 && p.fim <= fim + 0.3).map((p) => ({ t: p.t, ini: +(p.ini - ini).toFixed(2), fim: +(p.fim - ini).toFixed(2) }));

/* -------- servidor local de arquivos (Remotion lê os vídeos por http) -------- */
let PORTA = 0;
const servidor = http.createServer((req, res) => {
  const nome = decodeURIComponent((req.url || "/").split("?")[0]).replace(/^\/+/, "");
  const arq = path.join(TRAB, path.basename(nome));
  if (!fs.existsSync(arq)) return res.writeHead(404).end();
  const tam = fs.statSync(arq).size;
  const range = req.headers.range;
  const tipo = /\.(jpe?g)$/i.test(arq) ? "image/jpeg" : /\.png$/i.test(arq) ? "image/png" : "video/mp4";
  if (range) {
    const [a, b] = range.replace("bytes=", "").split("-");
    const ini = Number(a);
    const fim = b ? Number(b) : tam - 1;
    res.writeHead(206, { "Content-Range": `bytes ${ini}-${fim}/${tam}`, "Accept-Ranges": "bytes", "Content-Length": fim - ini + 1, "Content-Type": tipo });
    fs.createReadStream(arq, { start: ini, end: fim }).pipe(res);
  } else {
    res.writeHead(200, { "Content-Length": tam, "Content-Type": tipo, "Accept-Ranges": "bytes" });
    fs.createReadStream(arq).pipe(res);
  }
});
const local = (arq) => `http://127.0.0.1:${PORTA}/${encodeURIComponent(path.basename(arq))}`;

let SERVE_URL = null;
async function prepararRemotion() {
  if (SERVE_URL) return SERVE_URL;
  log("preparando o Remotion (1ª vez demora um pouco)…");
  if (!process.env.BROWSER) await ensureBrowser();
  SERVE_URL = await bundle({ entryPoint: path.join(RAIZ, "remotion", "index.tsx") });
  return SERVE_URL;
}

async function renderizar(props, saida, capaSaida) {
  const serveUrl = await prepararRemotion();
  const browserExecutable = process.env.BROWSER || undefined;
  const comp = await selectComposition({ serveUrl, id: "Esteira", inputProps: props, browserExecutable });
  let ultimo = -1;
  await renderMedia({
    composition: comp, serveUrl, codec: "h264", crf: 20, outputLocation: saida, inputProps: props, browserExecutable,
    concurrency: Math.max(1, Math.min(Number(process.env.CONCORRENCIA || 4), os.cpus().length)),
    onProgress: ({ progress }) => {
      const p = Math.floor(progress * 10);
      if (p !== ultimo) { ultimo = p; log(`renderizando ${p * 10}%`); }
    },
  });
  const capaComp = await selectComposition({ serveUrl, id: "Esteira", inputProps: { ...props, capa: true }, browserExecutable });
  const frameCapa = Math.min(capaComp.durationInFrames - 1, Math.round(((props.destaques[0]?.inicio ?? 1) + 0.2) * 30));
  await renderStill({ composition: capaComp, serveUrl, output: capaSaida, frame: frameCapa, imageFormat: "jpeg", inputProps: { ...props, capa: true }, browserExecutable });
}

async function enviar(arq, nomeDestino, tipo) {
  if (process.env.TESTE_SEM_ENVIO) { const d = path.join(TRAB, "enviado-" + nomeDestino); await fsp.copyFile(arq, d); return d; }
  const r = await upload(`esteira/${nomeDestino}`, fs.readFileSync(arq), {
    access: "public",
    contentType: tipo,
    handleUploadUrl: `${FAROL}/api/esteira/upload`,
    clientPayload: TOKEN,
    multipart: fs.statSync(arq).size > 20 * 1024 * 1024,
  });
  return r.url;
}

/* -------- um job -------- */
async function processar({ job, estilo, empresa, driveToken }) {
  log(`▶ ${job.fluxo.toUpperCase()} "${job.titulo}" (${job.id.slice(0, 8)})`);
  const historico = [];
  const anota = (m) => { historico.push(`${new Date().toISOString()} ${m}`); log(m); };

  const principal = job.fontes.find((f) => f.papel === "principal" || f.papel === "reacao");
  const viral = job.fontes.find((f) => f.papel === "viral");
  const arqPrincipal = await baixarDrive(principal, driveToken);
  const arqViral = viral ? await baixarDrive(viral, driveToken) : null;
  const durTotal = await duracao(arqPrincipal);
  const palavrasTodas = await transcrever(arqPrincipal, principal.drive_id);
  anota(`transcrição: ${palavrasTodas.length} palavras`);

  // Corte (vídeo longo, ainda sem trecho): só escolhe os trechos e divide
  if (job.fluxo === "cortes" && !job.corte) {
    const { r } = await farol("ia", { tarefa: "cortes", empresa, titulo: job.titulo, segmentos: segmentos(palavrasTodas), duracao: durTotal });
    const cortes = (r.cortes || [])
      .map((c) => ({ inicio: Math.max(0, +c.inicio), fim: Math.min(durTotal, +c.fim), titulo: String(c.titulo || "") }))
      .filter((c) => c.fim - c.inicio >= 10);
    if (!cortes.length) throw new Error("A IA não encontrou trechos bons para cortar.");
    await farol("status", { id: job.id, cortes });
    anota(`${cortes.length} cortes criados`);
    return;
  }

  const ini = job.corte ? job.corte.inicio : 0;
  const fim = job.corte ? job.corte.fim : durTotal;
  const dur = +(fim - ini).toFixed(2);
  const palavras = recorte(palavrasTodas, ini, fim);
  const segs = segmentos(palavras);
  const viralDur = arqViral ? await duracao(arqViral) : null;

  let problemas = [];
  let tentativas = job.tentativas || 0;
  let resultado = null;

  for (;;) {
    const { r: plano } = await farol("ia", { tarefa: "plano", empresa, fluxo: job.fluxo, titulo: job.titulo, segmentos: segs, duracao: dur, ajuste: job.ajuste, problemas });
    anota(`plano: ${plano.broll?.length || 0} imagens, ${plano.destaques?.length || 0} destaques`);

    const broll = [];
    if (job.fluxo === "noticias") {
      for (const [i, b] of (plano.broll || []).entries()) {
        const inicio = Math.max(2.8, +b.inicio);
        const fimB = Math.min(dur - 0.5, Math.max(inicio + 1.5, +b.fim));
        if (fimB <= inicio) continue;
        if (b.tipo === "texto" || !b.busca) {
          if (b.texto) broll.push({ inicio, fim: fimB, texto: b.texto });
          continue;
        }
        // "ia" ainda não tem gerador configurado: usa o banco gratuito com a mesma descrição
        const { url } = await farol("imagem", { busca: b.busca, tipo: b.tipo });
        const arq = url ? await baixarUrl(url, `${job.id}-b${i}.jpg`) : null;
        if (arq) broll.push({ inicio, fim: fimB, url: local(arq) });
        else if (b.texto) broll.push({ inicio, fim: fimB, texto: b.texto });
      }
    }

    const soFalaDe = job.fluxo === "react" && plano.so_fala_a_partir_de != null ? Math.min(dur, Math.max(0, +plano.so_fala_a_partir_de)) : null;
    const props = {
      modo: job.fluxo === "react" ? "react" : "principal",
      fonte: local(arqPrincipal),
      inicio: ini,
      duracao: dur,
      viral: arqViral ? local(arqViral) : null,
      viralDur,
      soFalaDe,
      palavras,
      destaques: (plano.destaques || []).map((d) => ({ inicio: +d.inicio, fim: +d.fim })),
      broll,
      estilo,
      tituloCapa: String(plano.titulo_capa || job.titulo).slice(0, 60),
    };

    const saida = path.join(TRAB, `${job.id}.mp4`);
    const capa = path.join(TRAB, `${job.id}-capa.jpg`);
    await renderizar(props, saida, capa);
    const durFinal = await duracao(saida);

    const checagens = {
      duracao_final: durFinal,
      primeira_fala_em: palavras[0]?.ini ?? null,
      ultima_fala_termina_em: palavras.at(-1)?.fim ?? null,
      termina_com_pontuacao: /[.!?]$/.test(palavras.at(-1)?.t ?? ""),
      palavras_longas_na_legenda: palavras.filter((p) => p.t.length > 16).map((p) => p.t),
      imagens_de_apoio: broll.length,
    };
    const { r: rev } = await farol("ia", { tarefa: "revisao", empresa, fluxo: job.fluxo, titulo: job.titulo, duracao: durFinal, segmentos: segs, plano, checagens });
    const nota = Math.max(0, Math.min(10, Number(rev.nota) || 0));
    anota(`revisão IA: nota ${nota}${rev.problemas?.length ? ` — ${rev.problemas.join("; ")}` : ""}`);
    resultado = { plano, rev, nota, saida, capa };
    if (nota >= NOTA_MIN || tentativas >= 2) break;
    tentativas++;
    problemas = rev.problemas || [];
    anota(`nota baixa: refazendo (tentativa ${tentativas}/2)`);
  }

  anota("enviando o vídeo para o Farol");
  const saidaUrl = await enviar(resultado.saida, `${job.id}.mp4`, "video/mp4");
  const capaUrl = await enviar(resultado.capa, `${job.id}-capa.jpg`, "image/jpeg");
  await farol("status", {
    id: job.id,
    status: "aguardando",
    saida_url: saidaUrl,
    capa_url: capaUrl,
    legenda: resultado.plano.legenda || "",
    plano: resultado.plano,
    revisao: { nota: resultado.nota, problemas: resultado.rev.problemas || [], resumo: resultado.rev.resumo || "", atencao: resultado.nota < NOTA_MIN },
    nota_ia: resultado.nota,
    tentativas,
    erro: null,
    log: historico.join("\n"),
  });
  for (const f of [resultado.saida, resultado.capa]) await fsp.rm(f, { force: true });
  log(`✔ pronto para aprovação (nota ${resultado.nota})`);
}

async function limparAntigos() {
  const limite = Date.now() - 7 * 86400_000;
  for (const f of await fsp.readdir(TRAB)) {
    const p = path.join(TRAB, f);
    const st = await fsp.stat(p).catch(() => null);
    if (st && st.mtimeMs < limite) await fsp.rm(p, { force: true });
  }
}

async function ciclo() {
  let dados;
  try {
    dados = await farol("proximo");
  } catch (e) {
    log("sem conexão com o Farol:", e.message);
    return;
  }
  if (!dados.job) return;
  try {
    await processar(dados);
  } catch (e) {
    log("✖ erro:", e.message);
    await farol("status", { id: dados.job.id, status: "erro", erro: e.message }).catch(() => {});
  }
}

servidor.listen(0, "127.0.0.1", async () => {
  PORTA = servidor.address().port;
  log(`Worker do Farol ligado (${FAROL}). Procurando vídeos a cada ${INTERVALO / 1000}s.`);
  await limparAntigos().catch(() => {});
  for (;;) {
    await ciclo();
    await new Promise((r) => setTimeout(r, INTERVALO));
  }
});
