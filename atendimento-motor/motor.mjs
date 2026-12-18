// Motor de WhatsApp do Atendimento (Farol PIER7).
// Conecta o WhatsApp de cada clínica por QR code e conversa com o Farol, que decide tudo.
// Regra de segurança: o motor NÃO responde nada sozinho; só envia o que o Farol mandar.
import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import pino from "pino";
import makeWASocket, { DisconnectReason, useMultiFileAuthState, downloadMediaMessage, fetchLatestBaileysVersion, Browsers } from "baileys";

const FAROL = (process.env.FAROL_URL || "https://empresastanaka.vercel.app").replace(/\/$/, "");
const TOKEN = process.env.ATEND_TOKEN || "";
const DADOS = process.env.DATA_DIR || path.resolve("dados");
const INTERVALO = Number(process.env.INTERVALO_MS || 5000);
if (!TOKEN) { console.error("Falta ATEND_TOKEN"); process.exit(1); }
fs.mkdirSync(DADOS, { recursive: true });

const log = (...a) => console.log(new Date().toISOString(), ...a);
// um erro solto do WhatsApp não pode derrubar o processo (o s6 religaria em loop e o WhatsApp bloqueia)
process.on("uncaughtException", (e) => log("erro não tratado:", e?.message || e));
process.on("unhandledRejection", (e) => log("promessa rejeitada:", e?.message || e));
const silencioso = pino({ level: "silent" });
const sessoes = new Map(); // clinicaId -> { sock, status, qr, numero, grupos: Map(nome->jid), enviados: Set }

async function farol(acao, body) {
  const r = await fetch(`${FAROL}/api/atendimento/motor/${acao}`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body ?? {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Farol ${acao}: ${r.status} ${j.error ?? ""}`);
  return j;
}

// nome de grupo comparável: sem acento, sem emoji, minúsculo, espaços únicos
const chaveGrupo = (n) => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
const comPrazo = (p, ms, msg) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error(msg)), ms))]);
const soDigitos = (jid) => String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
const textoDe = (m) => m?.conversation || m?.extendedTextMessage?.text || m?.imageMessage?.caption || m?.videoMessage?.caption || m?.buttonsResponseMessage?.selectedDisplayText || m?.listResponseMessage?.title || null;
const citadoDe = (m) => { const q = m?.extendedTextMessage?.contextInfo?.quotedMessage || m?.imageMessage?.contextInfo?.quotedMessage; return q ? textoDe(q) : null; };
// número real de quem mandou (o WhatsApp novo pode usar @lid)
const numeroDe = (key) => soDigitos(key.senderPn || key.participantPn || key.remoteJidAlt || key.participantAlt || (key.remoteJid?.endsWith("@g.us") ? key.participant : key.remoteJid));

// lista de grupos: guardada em disco e pedida ao WhatsApp no máximo a cada 30 min (com espera crescente se der rate-overlimit)
const arqGrupos = (id) => path.join(DADOS, `grupos-${id}.json`);
function carregarGrupos(id, s) {
  try {
    const lista = JSON.parse(fs.readFileSync(arqGrupos(id), "utf8"));
    s.grupos = new Map(lista.map((g) => [chaveGrupo(g.nome), g.id]));
    s.nomesGrupo = new Map(lista.map((g) => [g.id, g.nome]));
    s.gruposEm = lista.length ? fs.statSync(arqGrupos(id)).mtimeMs : 0;
  } catch { s.gruposEm = 0; }
}
async function atualizarGrupos(s, forcar = false) {
  const agora = Date.now();
  if (s.gruposEspera && agora < s.gruposEspera) return;
  if (!forcar && s.gruposEm && agora - s.gruposEm < 30 * 60_000) return;
  if (!s.sock) return;
  try {
    const gs = await comPrazo(s.sock.groupFetchAllParticipating(), 30000, "lista de grupos demorou");
    const lista = Object.values(gs).map((g) => ({ id: g.id, nome: String(g.subject || "").trim() }));
    s.grupos = new Map(lista.map((g) => [chaveGrupo(g.nome), g.id]));
    s.nomesGrupo = new Map(lista.map((g) => [g.id, g.nome]));
    s.gruposEm = agora; s.gruposFalhas = 0; s.gruposEspera = 0;
    fs.writeFileSync(arqGrupos(s.id), JSON.stringify(lista));
    log(`[${s.nome}] ${lista.length} grupos carregados`);
  } catch (e) {
    s.gruposFalhas = (s.gruposFalhas || 0) + 1;
    const espera = Math.min(60, 2 ** s.gruposFalhas) * 30_000; // 1 min, 2, 4… até 30 min
    s.gruposEspera = agora + espera;
    log(`[${s.nome}] grupos: ${e.message} — tento de novo em ${Math.round(espera / 60000)} min`);
  }
}

async function iniciar(clinicaId, nome) {
  if (sessoes.get(clinicaId)?.sock) return;
  const pasta = path.join(DADOS, clinicaId);
  const { state, saveCreds } = await useMultiFileAuthState(pasta);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  const sock = makeWASocket({
    auth: state, logger: silencioso, version, browser: Browsers.ubuntu("Farol PIER7"), markOnlineOnConnect: false, syncFullHistory: false,
    shouldSyncHistoryMessage: () => false, getMessage: async () => undefined, // sem histórico; pedidos de reenvio não derrubam
  });
  const s = sessoes.get(clinicaId) ?? { status: "aguardando_qr", qr: null, numero: null, grupos: new Map(), nomesGrupo: new Map(), enviados: new Set(), nome };
  s.id = clinicaId; s.nome = nome || s.nome; s.sock = sock;
  if (!s.gruposEm) carregarGrupos(clinicaId, s);
  sessoes.set(clinicaId, s);
  sock.ev.on("creds.update", saveCreds);
  sock.ev.on("connection.update", async (u) => {
    if (u.qr) { s.status = "aguardando_qr"; s.qr = await QRCode.toDataURL(u.qr, { margin: 1, width: 320 }); log(`[${nome}] QR novo`); }
    if (u.connection === "open") {
      s.status = "conectado"; s.qr = null; s.numero = soDigitos(sock.user?.id); s.quedas = 0; log(`[${nome}] conectado ${s.numero}`);
      setTimeout(() => atualizarGrupos(s).catch(() => {}), 15000); // não pede grupos logo na conexão
    }
    if (u.connection === "close") {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      s.sock = null;
      if (code === DisconnectReason.loggedOut) { log(`[${nome}] deslogado`); s.status = "desconectado"; s.qr = null; fs.rmSync(pasta, { recursive: true, force: true }); }
      else {
        s.quedas = (s.quedas || 0) + 1;
        const espera = Math.min(300, 5 * 2 ** (s.quedas - 1)) * 1000; // 5 s, 10, 20… até 5 min
        log(`[${nome}] caiu (${code}), reconectando em ${espera / 1000}s`);
        setTimeout(() => iniciar(clinicaId, nome).catch((e) => log(e.message)), espera);
      }
    }
  });
  sock.ev.on("groups.update", () => { s.gruposEm = 0; });
  // confirmação de entrega das mensagens que o motor enviou (2 = servidor, 3 = entregue, 4 = lida)
  sock.ev.on("messages.update", (ups) => {
    for (const u of ups) if (s.enviados.has(u.key?.id) && u.update?.status) log(`[${s.nome}] status ${u.update.status} da mensagem ${u.key.id.slice(0, 8)}`);
  });
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      try { await tratar(clinicaId, s, msg); } catch (e) { log(`[${nome}] erro ao tratar:`, e.message); }
    }
  });
}

async function tratar(clinicaId, s, msg) {
  const jid = msg.key.remoteJid || "";
  if (!msg.message || jid === "status@broadcast" || jid.endsWith("@newsletter")) return;
  const grupo = jid.endsWith("@g.us");
  const texto = textoDe(msg.message);
  if (msg.key.fromMe) {
    if (s.enviados.has(msg.key.id) || grupo) return; // enviada pelo próprio motor, ou no grupo
    // resposta manual pelo celular da clínica → o Farol pausa a IA para esse lead
    await farol("recebido", { clinicaId, de: s.numero, doCelular: true, para: numeroDe(msg.key), texto, waMessageId: msg.key.id });
    return;
  }
  if (grupo) {
    let nome = s.nomesGrupo.get(jid);
    if (!nome) { await atualizarGrupos(s, true); nome = s.nomesGrupo.get(jid); }
    if (!nome) return;
    await farol("recebido", { clinicaId, grupo: nome, de: numeroDe(msg.key), texto, citado: citadoDe(msg.message), waMessageId: msg.key.id });
    return;
  }
  let midiaBase64 = null, midiaTipo = null;
  const img = msg.message.imageMessage;
  if (img && Number(img.fileLength || 0) < 8 * 1024 * 1024) {
    const buf = await downloadMediaMessage(msg, "buffer", {}, { logger: silencioso, reuploadRequest: s.sock.updateMediaMessage });
    midiaBase64 = buf.toString("base64"); midiaTipo = img.mimetype || "image/jpeg";
  }
  if (!texto && !midiaBase64) return;
  await farol("recebido", { clinicaId, de: numeroDe(msg.key), texto, midiaBase64, midiaTipo, waMessageId: msg.key.id });
}

async function parar(clinicaId) {
  const s = sessoes.get(clinicaId);
  if (!s) return;
  try { await s.sock?.logout(); } catch {}
  s.sock = null; s.status = "desconectado"; s.qr = null;
  fs.rmSync(path.join(DADOS, clinicaId), { recursive: true, force: true });
  log(`[${s.nome}] desconectado a pedido do Farol`);
}

async function enviar(m) {
  const s = sessoes.get(m.clinicaId);
  if (!s?.sock || s.status !== "conectado") return farol("enviado", { id: m.id, erro: "WhatsApp da clínica desconectado" });
  let jid, numeroReal = null;
  if (m.tipo === "grupo") {
    const k = chaveGrupo(m.destino);
    jid = s.grupos.get(k);
    if (!jid) { await atualizarGrupos(s, true); jid = s.grupos.get(k) || [...s.grupos.entries()].find(([n]) => n.includes(k) || k.includes(n))?.[1]; }
    if (!jid) {
      const nomes = [...(s.nomesGrupo?.values() || [])].slice(0, 15).join(" | ");
      log(`[${s.nome}] grupo "${m.destino}" não encontrado. Grupos deste WhatsApp: ${nomes || "(nenhum carregado)"}`);
      return farol("enviado", { id: m.id, erro: `grupo "${m.destino}" não encontrado. Grupos vistos: ${nomes || "nenhum"}` });
    }
  } else {
    // confere qual formato do número existe no WhatsApp (com ou sem o 9)
    const d = String(m.destino).replace(/\D/g, "");
    const variantes = [d];
    if (d.length === 13 && d[4] === "9") variantes.push(d.slice(0, 4) + d.slice(5));
    if (d.length === 12) variantes.push(d.slice(0, 4) + "9" + d.slice(4));
    let r;
    try { r = await comPrazo(s.sock.onWhatsApp(...variantes.map((v) => `${v}@s.whatsapp.net`)), 20000, "consulta do número demorou"); }
    catch (e) { log(`[${s.nome}] onWhatsApp:`, e.message); return farol("enviado", { id: m.id, erro: `consulta do número falhou: ${e.message}` }); }
    log(`[${s.nome}] onWhatsApp: ${JSON.stringify((r || []).map((x) => ({ jid: x.jid, exists: x.exists, lid: x.lid })))}`);
    const ok = (r || []).find((x) => x.exists);
    if (!ok) return farol("enviado", { id: m.id, erro: "número não tem WhatsApp" });
    jid = ok.jid; numeroReal = soDigitos(ok.jid);
  }
  try {
    await s.sock.sendPresenceUpdate("composing", jid).catch(() => {});
    await new Promise((r) => setTimeout(r, Math.min(6000, 800 + (m.texto?.length || 0) * 35)));
    const conteudo = m.midiaUrl ? { image: { url: m.midiaUrl }, caption: m.texto || undefined } : { text: m.texto || "" };
    const res = await comPrazo(s.sock.sendMessage(jid, conteudo), 30000, "envio demorou mais de 30s");
    await s.sock.sendPresenceUpdate("paused", jid).catch(() => {});
    if (!res?.key?.id) return farol("enviado", { id: m.id, erro: "WhatsApp não confirmou o envio" });
    s.enviados.add(res.key.id);
    if (s.enviados.size > 5000) s.enviados = new Set([...s.enviados].slice(-2000));
    await farol("enviado", { id: m.id, waMessageId: res.key.id, numeroReal });
    log(`[${s.nome}] enviado ${m.tipo} ${m.tipo === "grupo" ? m.destino : numeroReal}`);
  } catch (e) {
    log(`[${s.nome}] falha ao enviar ${m.tipo}:`, e.message);
    await farol("enviado", { id: m.id, erro: e.message });
  }
}

async function ciclo() {
  const estados = [...sessoes.entries()].map(([clinicaId, s]) => ({ clinicaId, status: s.status, numero: s.numero, qr: s.qr }));
  const r = await farol("sync", { estados });
  for (const x of r.sessoes || []) {
    const s = sessoes.get(x.clinicaId);
    if (x.quer === "conectado" && !s?.sock) await iniciar(x.clinicaId, x.nome).catch((e) => log("iniciar:", e.message));
    if (x.quer === "desconectado" && s && s.status !== "desconectado") await parar(x.clinicaId);
  }
  for (const m of r.enviar || []) {
    log(`→ enviar ${m.tipo} para ${m.tipo === "grupo" ? m.destino : String(m.destino).slice(0, 4) + "…" + String(m.destino).slice(-4)}`);
    await enviar(m).catch((e) => log("enviar:", e.message));
  }
}

log(`Motor do Atendimento ligado (${FAROL}).`);
// reabre as sessões que já estavam conectadas antes de reiniciar
for (const id of fs.readdirSync(DADOS)) if (!id.endsWith(".json") && fs.existsSync(path.join(DADOS, id, "creds.json"))) sessoes.set(id, { id, status: "conectado", grupos: new Map(), nomesGrupo: new Map(), enviados: new Set(), nome: id });
for (;;) {
  try { await ciclo(); } catch (e) { log(e.message); }
  await new Promise((r) => setTimeout(r, INTERVALO));
}
