import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { emailServiceAccount, erroServiceAccount } from "@/lib/esteira/drive";
import { statusWorker } from "@/lib/esteira/auth";
import { contasVizard } from "@/lib/esteira/vizard";
import { contasUploadPost, uploadPostAtivo } from "@/lib/esteira/uploadpost";
import { contasPadrao } from "@/lib/esteira";

/** Tela Conexões: o estado de cada integração que o Farol usa. Só leitura. */

export type Estado = "ok" | "atencao" | "desligado";
export type Conexao = {
  id: string; nome: string; uso: string; estado: Estado; detalhe: string;
  visto_em: string | null; empresas: string[]; contas?: { nome: string; rede: string; empresas: string[] }[];
  comoConectar: string[];
};

const NOMES_EMPRESA: Record<string, string> = { cp: "CP Desenvolvimento" };
export const nomeEmpresa = (slug: string) => NOMES_EMPRESA[slug] ?? slug;

const rows = <T,>(r: unknown) => (((r as { rows?: unknown[] }).rows ?? []) as T[]);
let tabela = false;
async function garantir() {
  if (tabela) return;
  await getDb().execute(sql`CREATE TABLE IF NOT EXISTS farol_pings (nome text PRIMARY KEY, em timestamptz NOT NULL DEFAULT now())`);
  tabela = true;
}

/** Marca que um serviço externo falou com o Farol agora (ex.: o robô da VPS). */
export async function registrarPing(nome: string) {
  await garantir();
  await getDb().execute(sql`INSERT INTO farol_pings (nome, em) VALUES (${nome}, now()) ON CONFLICT (nome) DO UPDATE SET em = now()`);
}

const min = (iso: string | null) => (iso ? (Date.now() - new Date(iso).getTime()) / 60_000 : Infinity);
const ha = (iso: string | null) => {
  const m = min(iso);
  if (!isFinite(m)) return "nunca";
  if (m < 2) return "agora há pouco";
  if (m < 60) return `há ${Math.round(m)} min`;
  if (m < 48 * 60) return `há ${Math.round(m / 60)} h`;
  return `há ${Math.round(m / 1440)} dias`;
};

export async function listarConexoes(): Promise<{ conexoes: Conexao[]; empresas: { slug: string; nome: string }[] }> {
  await garantir();
  const db = getDb();
  const cfgs = rows<{ account_slug: string; pastas: Record<string, string>; scan_em: string | null }>(
    await db.execute(sql`SELECT account_slug, pastas, scan_em FROM esteira_config ORDER BY account_slug`),
  );
  const pings = Object.fromEntries(rows<{ nome: string; em: string }>(await db.execute(sql`SELECT nome, em FROM farol_pings`)).map((p) => [p.nome, p.em]));
  const empresas = cfgs.map((c) => ({ slug: c.account_slug, nome: nomeEmpresa(c.account_slug) }));
  const todas = empresas.map((e) => e.slug);
  const out: Conexao[] = [];

  // Google Drive
  const driveCfg = !!process.env.GOOGLE_SA_JSON && !!process.env.ESTEIRA_DRIVE_ROOT;
  const saErro = erroServiceAccount();
  const ultimaVarredura = cfgs.map((c) => c.scan_em).filter(Boolean).sort().pop() ?? null;
  out.push({
    id: "drive", nome: "Google Drive", uso: "Traz os vídeos das pastas de cada empresa para a esteira do Estúdio.",
    estado: !driveCfg || saErro ? "desligado" : min(ultimaVarredura) > 30 ? "atencao" : "ok",
    detalhe: !driveCfg ? "Falta a conta de serviço ou a pasta raiz na Vercel." : saErro ? `Erro na conta de serviço: ${saErro}`
      : `Última varredura ${ha(ultimaVarredura)} · ${cfgs.filter((c) => c.pastas?.cortes).length} empresa(s) com pastas`,
    visto_em: ultimaVarredura, empresas: cfgs.filter((c) => c.pastas?.cortes).map((c) => c.account_slug),
    contas: emailServiceAccount() ? [{ nome: emailServiceAccount()!, rede: "Conta de serviço (compartilhe as pastas com ela)", empresas: todas }] : undefined,
    comoConectar: ["No Estúdio, clique em Configurar → Preparar pastas.", "Compartilhe a pasta raiz com o e-mail da conta de serviço como Editor."],
  });

  // Vizard
  const vzChave = !!process.env.VIZARD_API_KEY;
  let contas: Conexao["contas"] = [];
  let vzErro: string | null = null;
  if (vzChave) {
    try {
      const padrao = Object.fromEntries(await Promise.all(todas.map(async (s) => [s, await contasPadrao(s).catch(() => ({}))] as const)));
      contas = (await contasVizard()).map((c) => ({
        nome: c.page || c.username || c.id, rede: c.platform,
        empresas: todas.filter((s) => Object.values((padrao[s] ?? {}) as Record<string, string[]>).some((l) => l.includes(c.id))),
      }));
    } catch (e) { vzErro = e instanceof Error ? e.message : String(e); }
  }
  out.push({
    id: "vizard", nome: "Vizard", uso: "Publica os vídeos aprovados no Instagram, Facebook, YouTube e TikTok.",
    estado: !vzChave || vzErro ? "desligado" : contas.length ? "ok" : "atencao",
    detalhe: !vzChave ? "Falta VIZARD_API_KEY na Vercel." : vzErro ? vzErro : `${contas.length} conta(s) de rede conectada(s)`,
    visto_em: vzChave && !vzErro ? new Date().toISOString() : null, empresas: todas, contas,
    comoConectar: ["Conecte as redes dentro da Vizard (Social accounts).", "Elas aparecem aqui e no bloco Publicar sozinhas."],
  });

  // Upload-Post
  const upChave = uploadPostAtivo();
  let contasUp: Conexao["contas"] = [];
  let upErro: string | null = null;
  if (upChave) {
    try {
      const padrao = Object.fromEntries(await Promise.all(todas.map(async (s) => [s, await contasPadrao(s).catch(() => ({}))] as const)));
      contasUp = (await contasUploadPost()).filter((c) => !c.id.endsWith("#teste")).map((c) => ({
        nome: `${(c.username ?? c.id).replace(" · Upload-Post", "")}${c.status === "expired" ? " (reconectar)" : ""}`, rede: c.platform,
        empresas: todas.filter((s) => Object.values((padrao[s] ?? {}) as Record<string, string[]>).some((l) => l.includes(c.id))),
      }));
    } catch (e) { upErro = e instanceof Error ? e.message : String(e); }
  }
  out.push({
    id: "uploadpost", nome: "Upload-Post", uso: "Publica os vídeos aprovados com a capa do Farol no Instagram, Facebook, YouTube e TikTok.",
    estado: !upChave || upErro ? "desligado" : contasUp.length ? "ok" : "atencao",
    detalhe: !upChave ? "Ainda não ligado: falta UPLOAD_POST_API_KEY na Vercel." : upErro ? upErro : `${contasUp.length} conta(s) de rede conectada(s)`,
    visto_em: upChave && !upErro ? new Date().toISOString() : null, empresas: todas, contas: contasUp,
    comoConectar: ["No Upload-Post, crie um perfil por marca (cp, pier7, dm, cleber) e conecte as redes de cada um.", "Cole a chave da API na Vercel (UPLOAD_POST_API_KEY).", "As contas aparecem aqui e na aprovação do Estúdio sozinhas."],
  });

  // PC (editor)
  const w = await statusWorker().catch(() => null);
  out.push({
    id: "pc", nome: "PC (editor de vídeo)", uso: "Transcreve com o Whisper e monta os vídeos com o Remotion.",
    estado: !w ? "desligado" : min(w.usado_em) <= 5 ? "ok" : "atencao",
    detalhe: !w ? "Nenhum PC instalado ainda." : min(w.usado_em) <= 5 ? `Ligado · falou com o Farol ${ha(w.usado_em)}` : `Sem sinal ${ha(w.usado_em)}: o PC pode estar desligado.`,
    visto_em: w?.usado_em ?? null, empresas: todas,
    comoConectar: ["No Estúdio, baixe o editor (ZIP) e rode o instalar.ps1.", "Ele liga sozinho com o Windows."],
  });

  // IA (Hermes)
  const iaOk = !!process.env.HERMES_API_URL && !!process.env.HERMES_KEY_CRIATIVO;
  out.push({
    id: "ia", nome: "IA (agente criativo Hermes)", uso: "Escolhe os cortes, planeja a edição, revisa e escreve a legenda.",
    estado: iaOk ? "ok" : "desligado", detalhe: iaOk ? "Configurada" : "Falta HERMES_API_URL ou HERMES_KEY_CRIATIVO na Vercel.",
    visto_em: null, empresas: todas, comoConectar: ["A conexão é configurada na Vercel com o endereço e a chave do agente."],
  });

  // Banco de imagens
  const img = [process.env.PEXELS_API_KEY ? "Pexels" : null, process.env.PIXABAY_API_KEY ? "Pixabay" : null].filter(Boolean) as string[];
  out.push({
    id: "imagens", nome: "Banco de imagens", uso: "Imagens e vídeos de apoio (b-roll) dentro das edições.",
    estado: img.length ? "ok" : "desligado", detalhe: img.length ? `Ligado: ${img.join(" e ")}` : "Falta PEXELS_API_KEY ou PIXABAY_API_KEY na Vercel.",
    visto_em: null, empresas: todas, comoConectar: ["Crie uma chave grátis no Pexels e cole na Vercel como PEXELS_API_KEY."],
  });

  // Robô da VPS + WhatsApp de avisos
  const vps = pings["vps_postagens"] ?? null;
  out.push({
    id: "vps", nome: "Robô da VPS", uso: "Dispara a varredura do Drive e as publicações a cada poucos minutos.",
    estado: !vps ? "atencao" : min(vps) <= 15 ? "ok" : "desligado",
    detalhe: !vps ? "Ainda sem registro (aparece depois da próxima chamada da VPS)." : `Última chamada ${ha(vps)}`,
    visto_em: vps, empresas: todas, comoConectar: ["É o cron postagem-plataforma na VPS. Se parar, a esteira não varre nem publica."],
  });
  out.push({
    id: "whatsapp", nome: "WhatsApp de avisos", uso: "Avisa você quando um vídeo fica pronto para aprovar.",
    estado: "atencao", detalhe: "Pendente: o script da VPS ainda não envia os avisos (número do Bruninho).",
    visto_em: null, empresas: todas, comoConectar: ["Falta ajustar o postagem_plataforma.py na VPS para enviar os avisos."],
  });

  // WhatsApp das clínicas do Atendimento
  const clinicas = await db.execute(sql`SELECT company_slug, slug, nome, whatsapp_status, whatsapp_visto_em FROM atend_clinicas ORDER BY created_at`).catch(() => null);
  for (const c of ((clinicas as unknown as { rows?: { company_slug: string; slug: string; nome: string; whatsapp_status: string; whatsapp_visto_em: string | null }[] })?.rows ?? [])) {
    const visto = c.whatsapp_visto_em ? new Date(c.whatsapp_visto_em).toISOString() : null;
    const ligado = c.whatsapp_status === "conectado" && !!visto && min(visto) <= 10;
    out.push({
      id: `atend-${c.company_slug}-${c.slug}`, nome: `WhatsApp · ${c.nome}`, uso: "Atendente de IA da clínica: primeiro contato, perguntas e agendamento.",
      estado: ligado ? "ok" : c.whatsapp_status === "desconectado" ? "desligado" : "atencao",
      detalhe: ligado ? `Conectado · último sinal ${ha(visto!)}` : c.whatsapp_status === "aguardando_qr" ? "Aguardando a leitura do QR code." : c.whatsapp_status === "conectado" ? "Sem sinal do motor na VPS." : "Desconectado.",
      visto_em: visto, empresas: todas,
      comoConectar: [`Abra ${c.company_slug.toUpperCase()} → Atendimento → ${c.nome} → Conexão e gere o QR code.`],
    });
  }

  return { conexoes: out, empresas };
}
