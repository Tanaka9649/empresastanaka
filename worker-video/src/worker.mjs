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
import { renderMedia, renderStill, selectComposition, ensureBrowser, makeCancelSignal } from "@remotion/renderer";
import { upload } from "@vercel/blob/client";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FAROL = (process.env.FAROL_URL || "https://empresastanaka.vercel.app").replace(/\/$/, "");
const TOKEN = process.env.WORKER_TOKEN || "";
const PYTHON = process.env.PYTHON || (process.platform === "win32" ? "python" : "python3");
const MODELO = process.env.WHISPER_MODEL || "small";
const INTERVALO = Number(process.env.INTERVALO_SEG || 30) * 1000;
const TRAB = path.join(RAIZ, "trabalho");
const NOTA_MIN = 7;
const VERSAO = "2026.12.21e"; // igual a src/lib/esteira/versao.ts do Farol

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

// Pausa pelo Farol: enquanto edita, o worker pergunta se o job ainda é dele; se não for, para tudo na hora.
const PAUSA = { parar: false, filhos: new Set(), cancelar: null };
class Interrompido extends Error {}
const checar = () => { if (PAUSA.parar) throw new Interrompido("edição interrompida pelo Farol"); };
function interromper() {
  PAUSA.parar = true;
  for (const p of PAUSA.filhos) { try { p.kill(); } catch {} }
  try { PAUSA.cancelar?.(); } catch {}
}

function rodar(cmd, args) {
  return new Promise((ok, falha) => {
    checar();
    const p = spawn(cmd, args, { windowsHide: true });
    PAUSA.filhos.add(p);
    p.on("close", () => PAUSA.filhos.delete(p));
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
  if (fs.existsSync(destino) && fs.statSync(destino).size > 0) {
    // marca como usado agora: a limpeza do disco não apaga o original de um lote que ainda está sendo editado
    const agora = new Date(); await fsp.utimes(destino, agora, agora).catch(() => {});
    return destino;
  }
  log("baixando", fonte.nome);
  const r = await fetch(`${process.env.DRIVE_BASE || "https://www.googleapis.com/drive/v3/files"}/${fonte.drive_id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Drive ${r.status} ao baixar ${fonte.nome}`);
  // grava direto no disco, em fluxo: vídeo de horas não cabe na memória
  const tmp = destino + ".part";
  const { Readable } = await import("node:stream");
  const { pipeline } = await import("node:stream/promises");
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(tmp));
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
  checar();
  const { cancelSignal, cancel } = makeCancelSignal();
  PAUSA.cancelar = cancel;
  const ESPERA = 180_000; // tempo máximo para o Remotion carregar um quadro (o padrão de 30 s é pouco para vídeo pesado)
  const comp = await selectComposition({ serveUrl, id: "Esteira", inputProps: props, browserExecutable, timeoutInMilliseconds: ESPERA });
  let ultimo = -1;
  await renderMedia({
    composition: comp, serveUrl, codec: "h264", crf: 20, outputLocation: saida, inputProps: props, browserExecutable, timeoutInMilliseconds: ESPERA, cancelSignal,
    concurrency: Math.max(1, Math.min(Number(process.env.CONCORRENCIA || 4), os.cpus().length)),
    onProgress: ({ progress }) => {
      const p = Math.floor(progress * 10);
      if (p !== ultimo) { ultimo = p; log(`renderizando ${p * 10}%`); }
    },
  });
  const capaComp = await selectComposition({ serveUrl, id: "Esteira", inputProps: { ...props, capa: true }, browserExecutable, timeoutInMilliseconds: ESPERA });
  const frameCapa = Math.min(capaComp.durationInFrames - 1, Math.round(((props.destaques[0]?.inicio ?? 1) + 0.2) * 30));
  await renderStill({ composition: capaComp, serveUrl, output: capaSaida, frame: frameCapa, imageFormat: "jpeg", inputProps: { ...props, capa: true }, browserExecutable, timeoutInMilliseconds: ESPERA, cancelSignal });
  PAUSA.cancelar = null;
}

// Capa no modelo salvo no Farol: quadro limpo (sem título nem legenda do vídeo) + o mesmo desenho do editor de capa.
async function capaDoModelo(modelo, titulo, arqFonte, tempo, logoUrl, saida) {
  const quadro = saida.replace(/\.jpg$/, "-quadro.jpg");
  await rodar("ffmpeg", ["-y", "-ss", Math.max(0, tempo).toFixed(3), "-i", arqFonte, "-frames:v", "1", "-q:v", "2", quadro]);
  const serveUrl = await prepararRemotion();
  const browserExecutable = process.env.BROWSER || undefined;
  const inputProps = { layout: { ...modelo, texto: titulo }, fundo: local(quadro), logo: logoUrl || null };
  const comp = await selectComposition({ serveUrl, id: "Capa", inputProps, browserExecutable, timeoutInMilliseconds: 60_000 });
  await renderStill({ composition: comp, serveUrl, output: saida, frame: 0, imageFormat: "jpeg", jpegQuality: 92, inputProps, browserExecutable, timeoutInMilliseconds: 60_000 });
  await fsp.rm(quadro, { force: true }).catch(() => {});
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


/* -------- edições com ffmpeg (blocos do fluxo) -------- */
const H264 = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart"];

/** Junta vários vídeos (Início, Meio, Fim) num só, todos em 1080x1920. */
async function juntar(arqs, saida) {
  const ent = arqs.flatMap((a) => ["-i", a]);
  const norm = arqs.map((_, i) => `[${i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30[v${i}];[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`).join(";");
  const cat = arqs.map((_, i) => `[v${i}][a${i}]`).join("") + `concat=n=${arqs.length}:v=1:a=1[v][a]`;
  await rodar("ffmpeg", ["-y", ...ent, "-filter_complex", `${norm};${cat}`, "-map", "[v]", "-map", "[a]", "-crf", "18", ...H264, saida]);
  return saida;
}

/** Tira as pausas longas (> 0,6s sem fala) do trecho [ini, fim]. Devolve o novo arquivo e as palavras com tempos novos. */
async function tirarPausas(arq, ini, fim, palavras, saida) {
  const blocos = [];
  for (const p of palavras) {
    const a = Math.max(0, p.ini - 0.15), b = p.fim + 0.2;
    const ult = blocos.at(-1);
    if (ult && a - ult[1] <= 0.6) ult[1] = Math.max(ult[1], b);
    else blocos.push([a, b]);
  }
  const total = fim - ini;
  const cortes = blocos.map(([a, b]) => [Math.max(0, a), Math.min(total, b)]).filter(([a, b]) => b - a > 0.1);
  const ganho = total - cortes.reduce((n, [a, b]) => n + b - a, 0);
  if (cortes.length < 2 || ganho < 1) return null;
  const f = cortes.map(([a, b], i) => `[0:v]trim=${(ini + a).toFixed(3)}:${(ini + b).toFixed(3)},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=${(ini + a).toFixed(3)}:${(ini + b).toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`).join(";");
  const cat = cortes.map((_, i) => `[v${i}][a${i}]`).join("") + `concat=n=${cortes.length}:v=1:a=1[v][a]`;
  await rodar("ffmpeg", ["-y", "-i", arq, "-filter_complex", `${f};${cat}`, "-map", "[v]", "-map", "[a]", "-crf", "18", ...H264, saida]);
  // reposiciona as palavras na linha do tempo nova
  let acum = 0;
  const novas = [];
  for (const [a, b] of cortes) {
    for (const p of palavras) if (p.ini >= a - 0.01 && p.fim <= b + 0.01) novas.push({ t: p.t, ini: +(p.ini - a + acum).toFixed(2), fim: +(p.fim - a + acum).toFixed(2) });
    acum += b - a;
  }
  return { arq: saida, palavras: novas, dur: +acum.toFixed(2), ganho: +ganho.toFixed(1) };
}

/** Comprime o vídeo final conforme o bloco "Comprimir vídeo". */
async function comprimir(arq, qualidade) {
  const crf = { alta: 23, media: 27, leve: 31 }[qualidade] ?? 27;
  const saida = arq.replace(/\.mp4$/, "-c.mp4");
  const escala = qualidade === "leve" ? ["-vf", "scale=720:-2"] : [];
  await rodar("ffmpeg", ["-y", "-i", arq, ...escala, "-crf", String(crf), ...H264, saida]);
  await fsp.rename(saida, arq);
}

/* -------- um job -------- */
async function processar({ job, estilo, opts, empresa, driveToken }) {
  const acao = opts?.acao || {};
  log(`▶ ${job.fluxo.toUpperCase()} "${job.titulo}" (${job.id.slice(0, 8)})`);
  const historico = [];
  const anota = (m) => { historico.push(`${new Date().toISOString()} ${m}`); log(m); };

  const viral = job.fontes.find((f) => f.papel === "viral");
  let principal = job.fontes.find((f) => f.papel === "principal" || f.papel === "reacao");
  let arqPrincipal;
  if (job.fluxo === "combinar") {
    const ordem = { inicio: 0, meio: 1, fim: 2 };
    const partes = [...job.fontes].sort((a, b) => ordem[a.papel] - ordem[b.papel]);
    const arqs = [];
    for (const f of partes) arqs.push(await baixarDrive(f, driveToken));
    arqPrincipal = await juntar(arqs, path.join(TRAB, `${job.id}-junto.mp4`));
    principal = { drive_id: `combo-${job.id}`, nome: "combo.mp4" };
    anota(`juntou ${partes.length} trechos`);
  } else {
    arqPrincipal = await baixarDrive(principal, driveToken);
  }
  const arqViral = viral ? await baixarDrive(viral, driveToken) : null;
  const durTotal = await duracao(arqPrincipal);
  const palavrasTodas = await transcrever(arqPrincipal, principal.drive_id);
  anota(`transcrição: ${palavrasTodas.length} palavras`);

  // Corte (vídeo longo, ainda sem trecho): só escolhe os trechos e divide
  if (job.fluxo === "cortes" && !job.corte && acao.resultado !== "inteiro") {
    const max = Number(acao.duracaoMax) || 90;
    // quantos cortes: o que foi escolhido em "Novos vídeos" (número ou "max"); sem escolha, o do fluxo
    const alvo = job.opcoes?.cortes ?? acao.quantidade;
    const maximo = alvo === "max";
    const qtd = maximo ? 60 : Math.max(1, Math.min(60, Number(alvo) || 10));
    // vídeo longo: a IA lê a transcrição em janelas de 25 min (um pedido por janela), para não perder nada depois da 1ª hora
    const JANELA = 1500;
    const nJan = durTotal > 2400 ? Math.ceil(durTotal / JANELA) : 1;
    const tamJan = durTotal / nJan;
    const achados = [];
    for (let j = 0; j < nJan; j++) {
      checar();
      const a = j * tamJan, b = j === nJan - 1 ? durTotal + 1 : (j + 1) * tamJan;
      const pal = nJan === 1 ? palavrasTodas : palavrasTodas.filter((p) => p.ini >= a && p.ini < b);
      if (pal.length < 30) continue;
      const pedir = maximo ? 8 : Math.min(12, Math.max(1, Math.ceil(qtd / nJan) + 1));
      if (nJan > 1) log(`escolhendo cortes: parte ${j + 1} de ${nJan}`);
      try {
        const { r } = await farol("ia", { tarefa: "cortes", id: job.id, empresa, titulo: job.titulo, segmentos: segmentos(pal), duracao: nJan === 1 ? durTotal : tamJan, quantidade: nJan === 1 ? Math.min(12, qtd) : pedir, duracaoMax: max, maximo });
        achados.push(...(r.cortes || []));
      } catch (e) { if (PAUSA.parar || nJan === 1) throw e; anota(`parte ${j + 1} sem cortes (${String(e.message).slice(0, 100)})`); }
    }
    const validos = achados
      .map((c) => ({ inicio: Math.max(0, +c.inicio), fim: Math.min(durTotal, +c.fim, Math.max(0, +c.inicio) + max + 3), titulo: String(c.titulo || ""), motivo: c.motivo ? String(c.motivo) : "", nota: Number(c.nota) || 0 }))
      .filter((c) => c.fim - c.inicio >= 10)
      .sort((x, y) => y.nota - x.nota);
    const cortes = [];
    for (const c of validos) {
      if (cortes.length >= qtd) break;
      if (cortes.some((o) => c.inicio < o.fim && o.inicio < c.fim)) continue; // sem sobreposição
      cortes.push({ ...c, texto: palavrasTodas.filter((p) => p.ini >= c.inicio && p.ini < c.fim).map((p) => p.t).join(" ").replace(/\s+/g, " ").trim().slice(0, 380) });
    }
    cortes.sort((x, y) => x.inicio - y.inicio);
    if (!cortes.length) throw new Error("A IA não encontrou trechos bons para cortar.");
    await farol("status", { id: job.id, cortes });
    anota(`${cortes.length} cortes criados`);
    return;
  }

  let ini = job.corte ? job.corte.inicio : 0;
  let fim = job.corte ? job.corte.fim : durTotal;
  let dur = +(fim - ini).toFixed(2);
  let palavras = recorte(palavrasTodas, ini, fim);
  // bloco de edição: tirar pausas (não vale para react, que acompanha o viral)
  if (acao.removerPausas && job.fluxo !== "react" && palavras.length > 3) {
    const r = await tirarPausas(arqPrincipal, ini, fim, palavras, path.join(TRAB, `${job.id}-sem-pausas.mp4`)).catch((e) => { anota(`não consegui tirar as pausas: ${e.message}`); return null; });
    if (r) {
      arqPrincipal = r.arq; palavras = r.palavras; ini = 0; fim = r.dur; dur = r.dur;
      anota(`pausas removidas: ${r.ganho}s a menos`);
    }
  }
  // corta só o trecho usado para um arquivo pequeno: o Remotion trava ao buscar quadros no meio de um vídeo longo (.MOV de live)
  if (job.fluxo !== "react" && (ini > 0.5 || durTotal - fim > 5)) {
    const trecho = path.join(TRAB, `${job.id}-trecho.mp4`);
    try {
      await rodar("ffmpeg", ["-y", "-ss", ini.toFixed(3), "-i", arqPrincipal, "-t", dur.toFixed(3),
        "-vf", "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))'", "-crf", "18", ...H264, trecho]);
      arqPrincipal = trecho; ini = 0; fim = dur;
      anota("trecho recortado antes da edição");
    } catch (e) { anota(`não consegui recortar o trecho antes (${e.message.slice(0, 120)}); sigo com o vídeo inteiro`); }
  }
  const segs = segmentos(palavras);
  const viralDur = arqViral ? await duracao(arqViral) : null;

  let problemas = [];
  let tentativas = job.tentativas || 0;
  let resultado = null;

  // edição elaborada: baixa as imagens da pasta Referências, converte para PNG e manda miniaturas para o Claude escolher quais usar
  const refs = [];
  if (opts?.elaborada && job.fluxo !== "react") {
    for (const f of (opts.refs || []).slice(0, 24)) {
      checar();
      try {
        const orig = await baixarDrive(f, driveToken);
        const png = path.join(TRAB, `${f.drive_id}-ref.png`);
        const mini = path.join(TRAB, `${f.drive_id}-mini.jpg`);
        if (!fs.existsSync(png)) await rodar("ffmpeg", ["-y", "-i", orig, "-frames:v", "1", "-vf", "scale='min(1400,iw)':-2", png]);
        if (!fs.existsSync(mini)) await rodar("ffmpeg", ["-y", "-i", orig, "-frames:v", "1", "-vf", "scale='min(512,iw)':-2", "-q:v", "6", mini]);
        const agora = new Date(); for (const a of [png, mini]) await fsp.utimes(a, agora, agora).catch(() => {});
        refs.push({ nome: f.nome, png, b64: fs.readFileSync(mini).toString("base64") });
      } catch (e) { if (PAUSA.parar) throw e; anota(`referência "${f.nome}" ignorada (${String(e.message).slice(0, 80)})`); }
    }
    anota(`edição elaborada: ${refs.length} imagem(ns) de referência disponível(is)`);
  }

  for (;;) {
    checar();
    const { r: plano } = await farol("ia", { tarefa: "plano", id: job.id, empresa, fluxo: job.fluxo, titulo: job.titulo, segmentos: segs, duracao: dur, ajuste: job.ajuste, problemas, refs: refs.map((x) => ({ nome: x.nome, b64: x.b64 })) });
    anota(opts?.elaborada ? `plano elaborado: ${plano.enquadres?.length || 0} enquadres, ${plano.frases?.length || 0} frases grandes, ${plano.imagens?.length || 0} imagens de referência` : `plano: ${plano.broll?.length || 0} imagens, ${plano.destaques?.length || 0} destaques`);

    const broll = [];
    if (job.fluxo === "noticias" && acao.imagens !== false) {
      for (const [i, b] of (plano.broll || []).slice(0, Number(acao.maxImagens) || 10).entries()) {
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
      // só na edição elaborada
      enquadres: plano.enquadres || [],
      frases: plano.frases || [],
      imagens: (plano.imagens || []).filter((m) => refs[m.ref - 1]).map((m) => ({ inicio: +m.inicio, fim: +m.fim, modo: m.modo, url: local(refs[m.ref - 1].png) })),
    };

    const saida = path.join(TRAB, `${job.id}.mp4`);
    const capa = path.join(TRAB, `${job.id}-capa.jpg`);
    await renderizar(props, saida, capa);
    if (opts?.comprimir) { await comprimir(saida, opts.comprimir.qualidade); anota(`comprimido (${opts.comprimir.qualidade})`); }
    const durFinal = await duracao(saida);

    const checagens = {
      duracao_final: durFinal,
      primeira_fala_em: palavras[0]?.ini ?? null,
      ultima_fala_termina_em: palavras.at(-1)?.fim ?? null,
      termina_com_pontuacao: /[.!?]$/.test(palavras.at(-1)?.t ?? ""),
      palavras_longas_na_legenda: palavras.filter((p) => p.t.length > 16).map((p) => p.t),
      imagens_de_apoio: broll.length,
    };
    checar();
    const { r: rev } = await farol("ia", { tarefa: "revisao", id: job.id, empresa, fluxo: job.fluxo, titulo: job.titulo, duracao: durFinal, segmentos: segs, plano, checagens });
    const nota = Math.max(0, Math.min(10, Number(rev.nota) || 0));
    anota(`revisão IA: nota ${nota}${rev.problemas?.length ? ` — ${rev.problemas.join("; ")}` : ""}`);
    resultado = { plano, rev, nota, saida, capa, props };
    // refaz no máximo 1 vez, e só quando a IA diz que reeditar resolve (problema no que foi dito não muda com edição)
    if (nota >= NOTA_MIN || tentativas >= 1 || rev.refazer === false) break;
    tentativas++;
    problemas = rev.problemas || [];
    anota(`nota baixa: refazendo (tentativa ${tentativas}/1)`);
  }

  checar();
  anota("enviando o vídeo para o Farol");
  // versão limpa (sem título, legenda nem barra) só para tirar o quadro da capa; se falhar, a capa usa o vídeo editado
  if (job.fluxo !== "react") {
    try {
      const limpo = path.join(TRAB, `${job.id}-limpo.mp4`);
      await rodar("ffmpeg", ["-y", "-ss", ini.toFixed(3), "-i", arqPrincipal, "-t", dur.toFixed(3), "-an",
        "-vf", "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))'", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-g", "15", "-pix_fmt", "yuv420p", "-movflags", "+faststart", limpo]);
      resultado.plano.limpo_url = await enviar(limpo, `${job.id}-limpo.mp4`, "video/mp4");
    } catch (e) { if (PAUSA.parar) throw e; anota(`sem vídeo limpo para a capa (${String(e.message).slice(0, 100)})`); }
  }
  // capa: se o vídeo tem modelo de capa escolhido, ela já sai nele (senão fica a capa padrão do Remotion)
  const modeloCapa = job.fluxo !== "react" ? opts?.capaModelo : null;
  const tempoCapa = Math.max(0.3, Math.min(dur - 0.3, (resultado.props.destaques[0]?.inicio ?? 1) + 0.2));
  const fazerCapa = async (titulo, saidaCapa) => {
    if (!modeloCapa) return false;
    try { await capaDoModelo(modeloCapa, titulo, arqPrincipal, ini + tempoCapa, estilo.logoUrl, saidaCapa); return true; }
    catch (e) { if (PAUSA.parar) throw e; anota(`capa no modelo falhou, fica a capa padrão (${String(e.message).slice(0, 100)})`); return false; }
  };
  if (await fazerCapa(resultado.props.tituloCapa, resultado.capa)) {
    resultado.plano.capa_layout = { ...modeloCapa, texto: resultado.props.tituloCapa, tempo: +tempoCapa.toFixed(2), fundoTipo: "video" };
    anota("capa feita no modelo");
  }
  const saidaUrl = await enviar(resultado.saida, `${job.id}.mp4`, "video/mp4");
  const capaUrl = await enviar(resultado.capa, `${job.id}-capa.jpg`, "image/jpeg");

  // variações para teste: o mesmo vídeo com outro título ou outro estilo (1 pedido de IA para todos os títulos; estilo não usa IA)
  const variacoes = [];
  const v = opts?.variacoes;
  if (v?.n > 0 && !job.ajuste && job.fluxo !== "react") {
    let lista = [];
    try {
      if (v.variar === "estilo") lista = (v.estilos || []).map((e) => ({ rotulo: `Estilo: ${e.nome}`, props: { ...resultado.props, estilo: e.estilo }, titulo: resultado.props.tituloCapa }));
      else {
        const { r } = await farol("ia", { tarefa: "titulos", id: job.id, empresa, titulo: job.titulo, atual: resultado.props.tituloCapa, segmentos: segs, quantidade: v.n });
        lista = (r.titulos || []).map((t) => ({ rotulo: `Título: ${t}`, props: { ...resultado.props, tituloCapa: t }, titulo: t, titulo_capa: t }));
      }
    } catch (e) { if (PAUSA.parar) throw e; anota(`não consegui montar as variações (${String(e.message).slice(0, 120)})`); }
    for (const [i, x] of lista.slice(0, v.n).entries()) {
      checar();
      const arqV = path.join(TRAB, `${job.id}-v${i + 1}.mp4`);
      const capaV = path.join(TRAB, `${job.id}-v${i + 1}-capa.jpg`);
      try {
        log(`variação ${i + 1}/${Math.min(lista.length, v.n)} — ${x.rotulo}`);
        await renderizar(x.props, arqV, capaV);
        if (opts?.comprimir) await comprimir(arqV, opts.comprimir.qualidade);
        await fazerCapa(x.titulo, capaV);
        variacoes.push({ rotulo: x.rotulo, titulo_capa: x.titulo_capa, saida_url: await enviar(arqV, `${job.id}-v${i + 1}.mp4`, "video/mp4"), capa_url: await enviar(capaV, `${job.id}-v${i + 1}-capa.jpg`, "image/jpeg") });
      } catch (e) { if (PAUSA.parar) throw e; anota(`variação ${i + 1} falhou (${String(e.message).slice(0, 120)})`); }
    }
    if (variacoes.length) anota(`${variacoes.length} variação(ões) criada(s)`);
  }
  await farol("status", {
    id: job.id,
    status: "aguardando",
    saida_url: saidaUrl,
    capa_url: capaUrl,
    legenda: resultado.plano.legenda || "",
    plano: resultado.plano,
    revisao: { nota: resultado.nota, problemas: resultado.rev.problemas || [], resumo: resultado.rev.resumo || "", atencao: resultado.nota < NOTA_MIN, gancho: resultado.rev.gancho || null, final: resultado.rev.final || null },
    nota_ia: resultado.nota,
    tentativas,
    erro: null,
    log: historico.join("\n"),
    variacoes,
  });
  for (const f of [resultado.saida, resultado.capa]) await fsp.rm(f, { force: true });
  log(`✔ pronto para aprovação (nota ${resultado.nota})`);
}

/** Espaço livre (GB) no disco onde o editor trabalha. */
async function livreGB() {
  try { const st = await fsp.statfs(TRAB); return (st.bavail * st.bsize) / 1024 ** 3; } catch { return null; }
}

/** Apaga arquivos de trabalho antigos. Com pouco espaço (ou forcar), apaga tudo que tem mais de 30 min. */
async function limparAntigos(forcar = false) {
  const livre = await livreGB();
  const apertado = forcar || (livre != null && livre < 8);
  const limite = Date.now() - (apertado ? 30 * 60_000 : 2 * 86400_000);
  let n = 0;
  for (const f of await fsp.readdir(TRAB)) {
    const p = path.join(TRAB, f);
    const st = await fsp.stat(p).catch(() => null);
    if (st && st.mtimeMs < limite) { await fsp.rm(p, { force: true, recursive: true }); n++; }
  }
  if (n) log(`limpeza: ${n} arquivo(s) de trabalho apagado(s)${apertado ? " (pouco espaço no disco)" : ""}`);
  return livre;
}

/** Apaga os arquivos intermediários de um job (junção, sem pausas, render que falhou). */
async function limparJob(id) {
  for (const f of await fsp.readdir(TRAB).catch(() => [])) if (f.startsWith(id)) await fsp.rm(path.join(TRAB, f), { force: true }).catch(() => {});
}

// Vídeo editado antes da correção da capa: recorta do original só o trecho usado (sem título nem legenda) para a capa. Sem IA.
async function quadroLimpo({ job, driveToken }) {
  log(`▶ quadro limpo para a capa de "${job.titulo}" (${job.id.slice(0, 8)})`);
  try {
    const fonte = job.fontes.find((f) => f.papel === "principal") || job.fontes[0];
    const arq = await baixarDrive(fonte, driveToken);
    const ini = job.corte ? Number(job.corte.inicio) : 0;
    const dur = job.corte ? Number(job.corte.fim) - ini : Math.min(await duracao(arq), 180);
    const limpo = path.join(TRAB, `${job.id}-limpo.mp4`);
    await rodar("ffmpeg", ["-y", "-ss", ini.toFixed(3), "-i", arq, "-t", dur.toFixed(3), "-an",
      "-vf", "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))'", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-g", "15", "-pix_fmt", "yuv420p", "-movflags", "+faststart", limpo]);
    const url = await enviar(limpo, `${job.id}-limpo.mp4`, "video/mp4");
    await farol("limpo", { id: job.id, url });
    log("✔ quadro limpo enviado");
  } catch (e) {
    log("✖ quadro limpo falhou:", e.message);
    await farol("limpo", { id: job.id, erro: String(e.message).slice(0, 200) }).catch(() => {});
  } finally {
    await limparJob(job.id).catch(() => {});
  }
}

async function ciclo() {
  let dados;
  try {
    dados = await farol("proximo", { v: VERSAO });
  } catch (e) {
    log("sem conexão com o Farol:", e.message);
    return;
  }
  if (!dados.job) return;
  PAUSA.parar = false; PAUSA.cancelar = null;
  if (dados.tarefa === "limpo") { await quadroLimpo(dados); return; }
  // a cada 8 s pergunta ao Farol se segue editando (falha de rede não interrompe)
  const vigia = setInterval(async () => {
    const j = await farol("vivo", { id: dados.job.id }).catch(() => null);
    if (j && j.continuar === false && !PAUSA.parar) { log("⏸ o Farol pediu para parar este vídeo — interrompendo"); interromper(); }
  }, 8000);
  try {
    const livre = await limparAntigos().catch(() => null);
    if (livre != null && livre < 3) throw new Error(`Disco do PC do editor quase cheio (${livre.toFixed(1)} GB livres). Libere espaço e clique em "Tentar de novo".`);
    await processar(dados);
  } catch (e) {
    if (PAUSA.parar) { log("⏸ edição interrompida (pausada ou retirada da fila no Farol). O vídeo volta do início quando retomarem."); return; }
    const semEspaco = /ENOSPC|no space left/i.test(e.message || "");
    log("✖ erro:", e.message);
    if (semEspaco) await limparAntigos(true).catch(() => {});
    const livre = await livreGB();
    const msg = semEspaco ? `O disco do PC do editor ficou sem espaço${livre != null ? ` (${livre.toFixed(1)} GB livres agora, depois da limpeza)` : ""}. Libere espaço no PC e clique em "Tentar de novo".` : e.message;
    await farol("status", { id: dados.job.id, status: "erro", erro: msg }).catch(() => {});
  } finally {
    clearInterval(vigia);
    await limparJob(dados.job.id).catch(() => {});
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
