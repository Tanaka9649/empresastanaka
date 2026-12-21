import { NextResponse } from "next/server";
import { emailServiceAccount, erroServiceAccount } from "@/lib/esteira/drive";
import { novoTokenWorker, statusWorker } from "@/lib/esteira/auth";
import { contasVizard } from "@/lib/esteira/vizard";
import { contasUploadPost, uploadPostAtivo } from "@/lib/esteira/uploadpost";
import { aprovar, decidirCortes, pedirLimpo, iniciarEdicao, type OpcoesJob, pausarEdicao, edicaoPausada, empresasEstudio, atualizarJob, contasPadrao, excluirJob, salvarCapa, obterConfig, obterJob, painel, prepararPastas, salvarConfig, sincronizarDrive, type Estilo } from "@/lib/esteira";
import { contaAtiva } from "@/lib/postagens";
import { gastoClaude, opcoesCapa, usoIA } from "@/lib/esteira/ia";
import { fluxoResolvido } from "@/lib/esteira/fluxos";
import { sessaoAtual, pode, type PapelSessao } from "@/lib/equipe";
import { VERSAO_EDITOR } from "@/lib/esteira/versao";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const ERR = (e: unknown, status = 400) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

/** Painel do Estúdio de vídeo (só o dono). */
export async function GET(req: Request) {
  const sess = await sessaoAtual();
  if (!sess) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  if (sp.get("empresas")) return NextResponse.json({ ok: true, ...(await empresasEstudio(sp.get("job") ?? undefined)) });
  const conta = sp.get("conta") ?? "cp";
  const [jobs, cfg, w, padrao, pausado, ia] = await Promise.all([painel(conta), obterConfig(conta), statusWorker(), contasPadrao(conta).catch(() => ({})), edicaoPausada(), usoIA().catch(() => null)]);
  const claude = await gastoClaude().catch(() => null);
  // empresa já ligada mas sem a pasta de Referências (criada depois): cria na primeira visita
  if (cfg.pastas.cortes && !cfg.pastas.referencias && sess.papel === "dono") {
    const c = await contaAtiva(conta);
    if (c) await prepararPastas(conta, c.nome).then((p) => { cfg.pastas = p; }).catch(() => {});
  }
  return NextResponse.json({
    ok: true,
    papel: sess.papel,
    jobs,
    config: cfg,
    contasPadrao: padrao,
    status: {
      drive: !!process.env.GOOGLE_SA_JSON && !!process.env.ESTEIRA_DRIVE_ROOT,
      saEmail: emailServiceAccount(),
      saErro: erroServiceAccount(),
      vizard: !!process.env.VIZARD_API_KEY || uploadPostAtivo(),
      uploadpost: uploadPostAtivo(),
      pexels: !!process.env.PEXELS_API_KEY || !!process.env.PIXABAY_API_KEY,
      worker: !!w || !!process.env.ESTEIRA_WORKER_TOKEN,
      ultimoWorker: w?.usado_em ?? null,
      editorAtualizado: w?.versao === VERSAO_EDITOR,
      pausado,
      ia,
      claude,
    },
  });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const conta = String(b.conta ?? "cp");
  const sess = await sessaoAtual();
  const precisa: PapelSessao = ["aprovar", "ajuste", "descartar", "excluir", "tentar_de_novo", "cancelar_agendamento", "reagendar", "pausar_edicao", "iniciar", "cortes"].includes(String(b.acao)) ? "aprovar" : b.acao === "contas_vizard" ? "ver" : ["capa_opcoes", "capa_salvar", "quadro_limpo"].includes(String(b.acao)) ? "editar" : "dono";
  if (!sess || !pode(sess.papel, precisa)) return NextResponse.json({ ok: false, error: "Você não tem permissão para isso." }, { status: 403 });
  try {
    switch (b.acao) {
      case "preparar_pastas": {
        const c = await contaAtiva(conta);
        if (!c) return ERR("empresa inválida");
        return NextResponse.json({ ok: true, pastas: await prepararPastas(conta, c.nome) });
      }
      case "token_worker":
        return NextResponse.json({ ok: true, token: await novoTokenWorker() });
      case "sincronizar":
        return NextResponse.json({ ok: true, ...(await sincronizarDrive(conta)) });
      case "capa_opcoes": {
        const job = await obterJob(String(b.id ?? ""));
        if (!job) return ERR("Vídeo não encontrado.");
        const pl = (job.plano ?? {}) as { titulo_capa?: string; destaques?: { inicio: number; fim: number }[] };
        const c = await contaAtiva(job.account_slug);
        const opcoes = await opcoesCapa({
          empresa: c?.nome ?? job.account_slug, titulo: job.titulo, legenda: job.legenda ?? "",
          duracao: Math.max(1, Number(b.duracao) || 30), destaques: Array.isArray(pl.destaques) ? pl.destaques : [],
          atual: pl.titulo_capa, pedido: b.pedido ? String(b.pedido).slice(0, 500) : undefined,
        });
        if (!opcoes.length) return ERR("A IA não devolveu opções. Tente de novo.");
        return NextResponse.json({ ok: true, opcoes });
      }
      case "capa_salvar": {
        const url = String(b.url ?? "");
        if (!/^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//i.test(url)) return ERR("Endereço de imagem inválido.");
        await salvarCapa(String(b.id ?? ""), url, b.layout ?? null);
        return NextResponse.json({ ok: true });
      }
      case "contas_vizard":
        {
          // Vizard e Upload-Post juntos; se um falhar, o outro ainda aparece
          const [vz, up] = await Promise.allSettled([process.env.VIZARD_API_KEY ? contasVizard() : Promise.resolve([]), uploadPostAtivo() ? contasUploadPost() : Promise.resolve([])]);
          const contas = [...(vz.status === "fulfilled" ? vz.value : []), ...(up.status === "fulfilled" ? up.value : [])];
          if (!contas.length && (vz.status === "rejected" || up.status === "rejected")) throw (vz.status === "rejected" ? vz.reason : (up as PromiseRejectedResult).reason);
          return NextResponse.json({ ok: true, contas });
        }
      case "config":
        await salvarConfig(conta, {
          estilo: b.estilo as Partial<Estilo> | undefined,
          contas_vizard: Array.isArray(b.contas_vizard) ? (b.contas_vizard as unknown[]).map(String) : undefined,
          intervalo_dias: typeof b.intervalo_dias === "number" ? Math.max(0, Math.min(30, b.intervalo_dias)) : undefined,
        });
        return NextResponse.json({ ok: true, config: await obterConfig(conta) });
      case "aprovar": {
        const id = String(b.id ?? "");
        const job = await obterJob(id);
        if (!job || job.status !== "aguardando") return ERR("Esse vídeo não está aguardando aprovação.");
        const quando = String(b.agendado_para ?? "");
        if (!quando || isNaN(Date.parse(quando))) return ERR("Escolha data e hora da postagem.");
        const legenda = String(b.legenda ?? "").trim();
        if (!legenda) return ERR("A legenda está vazia.");
        const fl = await fluxoResolvido(job.account_slug, job.fluxo).catch(() => null);
        const data = fl?.publicar?.quando === "imediato" ? new Date().toISOString() : new Date(quando).toISOString();
        const contas = Array.isArray(b.contas) ? (b.contas as unknown[]).map(String).filter(Boolean) : undefined;
        if (contas && !contas.length) return ERR("Escolha pelo menos uma rede para postar.");
        const legendas = b.legendas && typeof b.legendas === "object" ? Object.fromEntries(Object.entries(b.legendas as Record<string, unknown>).map(([k, v]) => [k, String(v ?? "")])) : undefined;
        await aprovar(id, { agendado_para: data, legenda, titulo: b.titulo ? String(b.titulo) : undefined, contas, legendas });
        return NextResponse.json({ ok: true });
      }
      case "ajuste": {
        const id = String(b.id ?? "");
        const txt = String(b.texto ?? "").trim();
        if (!txt) return ERR("Escreva o que ajustar.");
        await atualizarJob(id, { status: "ajuste", ajuste: txt.slice(0, 1500), tentativas: 0, erro: null });
        return NextResponse.json({ ok: true });
      }
      case "excluir":
        await excluirJob(String(b.id ?? ""));
        return NextResponse.json({ ok: true });
      case "reagendar": {
        const job = await obterJob(String(b.id ?? ""));
        const quando = new Date(String(b.agendado_para ?? ""));
        if (!job || job.status !== "agendado") return ERR("Só dá para mudar a data de um vídeo agendado.");
        if (Number.isNaN(quando.getTime()) || quando.getTime() < Date.now()) return ERR("Escolha uma data no futuro.");
        await atualizarJob(job.id, { agendado_para: quando.toISOString() });
        return NextResponse.json({ ok: true });
      }
      case "cortes": {
        const ids = (v: unknown) => (Array.isArray(v) ? v.map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)) : []);
        const n = await decidirCortes(conta, ids(b.aprovar), ids(b.recusar));
        return NextResponse.json({ ok: true, aprovados: n });
      }
      case "quadro_limpo": {
        const ids = b.todos ? "todos" as const : [String(b.id ?? "")].filter((x) => /^[0-9a-f-]{36}$/i.test(x));
        const n = await pedirLimpo(conta, ids);
        return NextResponse.json({ ok: true, pedidos: n });
      }
      case "iniciar": {
        const ids = (Array.isArray(b.ids) ? (b.ids as unknown[]) : [b.id]).map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
        if (!ids.length) return ERR("Escolha pelo menos um vídeo.");
        const n = await iniciarEdicao(conta, ids, (b.opcoes ?? {}) as OpcoesJob);
        return NextResponse.json({ ok: true, iniciados: n });
      }
      case "pausar_edicao": {
        const voltaram = await pausarEdicao(conta, b.pausar !== false);
        return NextResponse.json({ ok: true, voltaram });
      }
      case "descartar":
        await atualizarJob(String(b.id ?? ""), { status: "descartado" });
        return NextResponse.json({ ok: true });
      case "tentar_de_novo": {
        const job = await obterJob(String(b.id ?? ""));
        if (!job) return ERR("não encontrado");
        // erro de publicação → volta para agendado (publica de novo só nas contas que falharam); erro de edição → volta para a fila
        const publicacao = job.saida_url && job.legenda && job.agendado_para;
        await atualizarJob(job.id, { status: publicacao ? "agendado" : job.corte ? "editar" : "recebido", erro: null, tentativas: 0 });
        return NextResponse.json({ ok: true });
      }
      case "cancelar_agendamento":
        await atualizarJob(String(b.id ?? ""), { status: "aguardando", avisado: true });
        return NextResponse.json({ ok: true });
      default:
        return ERR("ação desconhecida");
    }
  } catch (e) {
    return ERR(e, 500);
  }
}
