import { NextResponse, after } from "next/server";
import { registrarVersaoWorker, workerAutorizado } from "@/lib/esteira/auth";
import { tokenDrive } from "@/lib/esteira/drive";
import { escolherCortes, legendasPorRede, planejar, planejarElaborado, revisar, variarTitulos, type Segmento } from "@/lib/esteira/ia";
import { listarModelos, listarModelosCapa } from "@/lib/esteira/modelos";
import { aposEntrega, referenciasDaEmpresa, reivindicarLimpo, salvarLimpo, baterPonto, criarVariacoes, marcarTempoEdicao, edicaoPausada, atualizarJob, dividirCortes, obterConfig, obterJob, publicarVencidos, reivindicar, sincronizarTudo } from "@/lib/esteira";
import { fluxoResolvido } from "@/lib/esteira/fluxos";
import { contaAtiva } from "@/lib/postagens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Worker do PC (header x-worker-token):
 *  POST proximo  → varre o Drive, publica vencidos e entrega 1 job + token do Drive + estilo
 *  POST ia       → {tarefa:"cortes"|"plano"|"revisao", ...}  decisões de IA (Luiz)
 *  POST imagem   → {busca, tipo} imagem de apoio (Pexels)
 *  POST vivo     → {id} o job ainda é para editar? (falso quando pausaram ou excluíram no meio)
 *  POST status   → {id, ...campos} atualiza o job (concluído, erro, cortes)
 */
export async function POST(req: Request, ctx: { params: Promise<{ acao: string }> }) {
  if (!(await workerAutorizado(req.headers.get("x-worker-token")))) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  const { acao } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (acao === "proximo") {
      after(async () => {
        await sincronizarTudo().catch(() => {});
        await publicarVencidos().catch(() => {});
      });
      const versao = typeof b.v === "string" ? b.v.slice(0, 20) : null;
      await registrarVersaoWorker(versao);
      const job = await reivindicar();
      if (!job) {
        // sem vídeo para editar: o editor novo aproveita para gerar o quadro limpo de capa dos vídeos antigos (não usa IA, vale mesmo com a edição pausada)
        const limpo = versao ? await reivindicarLimpo() : null;
        if (limpo) return NextResponse.json({ ok: true, job: limpo, tarefa: "limpo", driveToken: (await tokenDrive()).token });
        return NextResponse.json({ ok: true, job: null });
      }
      const [cfg, conta, drive, fl] = await Promise.all([obterConfig(job.account_slug), contaAtiva(job.account_slug), tokenDrive(), fluxoResolvido(job.account_slug, job.fluxo)]);
      // estilo: o modelo escolhido para este vídeo em "Novos vídeos"; sem escolha, o do bloco "Estilo de vídeo" do fluxo
      const op = job.opcoes ?? {};
      const [modelosEstilo, modelosCapa] = await Promise.all([
        op.modeloEstilo || (op.variacoes && op.variar === "estilo") ? listarModelos().catch(() => []) : Promise.resolve([]),
        op.modeloCapa ? listarModelosCapa().catch(() => []) : Promise.resolve([]),
      ]);
      type Bloco = NonNullable<NonNullable<typeof fl>["estilo"]>;
      const escolhido = modelosEstilo.find((m) => m.id === op.modeloEstilo);
      const a = (fl?.acao ?? {}) as Record<string, unknown>;
      const montar = (b: Bloco | undefined) => ({
        ...cfg.estilo,
        ...(b ? {
          cor: b.destaque, corTexto: b.cor, fonte: b.fonte, peso: b.peso, contorno: b.contorno, corContorno: b.corContorno,
          fundoTexto: b.fundoTexto, opacidadeFundo: b.opacidadeFundo, tamanho: b.tamanho, posX: b.posX, posY: b.posY,
          animacao: b.animacao, maiusculas: b.maiusculas, italico: b.italico, legendas: b.legendas, headline: b.headline,
          cta: b.cta, barraProgresso: b.barraProgresso, zoom: b.zoom, logoUrl: b.logoUrl ?? cfg.estilo.logoUrl,
          palavrasPorVez: b.palavrasPorVez ?? 3, destaqueTipo: b.destaqueTipo ?? "cor", opacidadeOutras: b.opacidadeOutras ?? 100, sombra: b.sombra ?? true,
          ctaAtivo: b.ctaAtivo ?? true, ctaDuracao: b.ctaDuracao ?? 2.8, ctaCorTexto: b.ctaCorTexto ?? "#000000", ctaCorFundo: b.ctaCorFundo ?? b.destaque,
          ctaFonte: b.ctaFonte ?? b.fonte, ctaTamanho: b.ctaTamanho ?? 52, ctaPos: b.ctaPos ?? "baixo",
          tituloFonte: b.tituloFonte ?? "Montserrat", tituloPeso: b.tituloPeso ?? 900, tituloTamanho: b.tituloTamanho ?? 76,
          tituloCorTexto: b.tituloCorTexto ?? "#000000", tituloCorFundo: b.tituloCorFundo ?? b.destaque, tituloFundo: b.tituloFundo ?? true,
          tituloContorno: b.tituloContorno ?? 4, tituloMaiusculas: b.tituloMaiusculas ?? true, tituloPosY: b.tituloPosY ?? 8, tituloDuracao: b.tituloDuracao ?? 2.6,
        } : {}),
        enquadramento: a.enquadramento ?? "preencher", videoPosX: a.posX ?? 50, videoPosY: a.posY ?? 50,
        ...(a.layout ? { reactLayout: a.layout } : {}),
        ...(a.volumeViral != null ? { volumeViral: Number(a.volumeViral) / 100 } : {}),
      });
      const estilo = montar((escolhido?.config as Bloco | undefined) ?? fl?.estilo);
      const n = Math.max(0, Math.min(10, Number(op.variacoes) || 0));
      const variacoes = n > 0 && job.fluxo !== "react"
        ? op.variar === "estilo"
          ? { variar: "estilo" as const, n, estilos: modelosEstilo.filter((m) => m.id !== escolhido?.id).slice(0, n).map((m) => ({ nome: m.nome, estilo: montar(m.config as Bloco) })) }
          : { variar: "titulo" as const, n }
        : null;
      const capaModelo = modelosCapa.find((m) => m.id === op.modeloCapa)?.config ?? null;
      // edição elaborada: manda a lista de imagens da pasta Referências para o editor baixar e mostrar ao Claude
      const refs = op.elaborada && job.fluxo !== "react" && (job.corte || job.fluxo !== "cortes") ? await referenciasDaEmpresa(job.account_slug).catch(() => []) : [];
      return NextResponse.json({ ok: true, job, estilo, opts: { acao: fl?.acao ?? null, comprimir: fl?.comprimir ?? null, variacoes, capaModelo, elaborada: !!op.elaborada, refs }, empresa: conta?.nome ?? job.account_slug, driveToken: drive.token });
    }

    if (acao === "limpo") {
      await salvarLimpo(String(b.id ?? ""), b.url ? String(b.url) : null);
      return NextResponse.json({ ok: true });
    }

    if (acao === "vivo") {
      return NextResponse.json({ ok: true, continuar: await baterPonto(String(b.id ?? "")) });
    }

    if (acao === "ia") {
      const t = b.tarefa;
      // o editor novo manda o id do vídeo: daí vêm as regras escritas em "Novos vídeos" e o modo elaborado
      const doJob = typeof b.id === "string" && /^[0-9a-f-]{36}$/i.test(b.id) ? await obterJob(b.id) : null;
      const obs = doJob?.opcoes?.obs ?? null;
      const { refs: refsIa, ...semRefs } = b as Record<string, unknown> & { refs?: { nome: string; b64: string }[] };
      const d = { ...semRefs, obs } as never;
      if (t === "cortes") return NextResponse.json({ ok: true, r: await escolherCortes(d) });
      if (t === "plano") {
        const t0 = Date.now();
        const r = doJob?.opcoes?.elaborada && doJob.fluxo !== "react" ? await planejarElaborado({ ...(d as Parameters<typeof planejarElaborado>[0]), refs: refsIa }) : await planejar(d);
        // legenda por rede: pedido à parte; se a IA falhar aqui, o vídeo segue só com a legenda geral
        const x = b as { empresa?: string; titulo?: string; segmentos?: Segmento[] };
        if (r.legenda && Date.now() - t0 < 200_000) r.legendas = await legendasPorRede({ empresa: String(x.empresa ?? ""), titulo: String(x.titulo ?? ""), legenda: r.legenda, segmentos: x.segmentos ?? [] }).catch(() => undefined);
        return NextResponse.json({ ok: true, r });
      }
      if (t === "revisao") return NextResponse.json({ ok: true, r: await revisar(d) });
      if (t === "titulos") return NextResponse.json({ ok: true, r: { titulos: await variarTitulos(d) } });
      return NextResponse.json({ ok: false, error: "tarefa inválida" }, { status: 400 });
    }

    if (acao === "imagem") {
      const busca = String(b.busca ?? "").slice(0, 80);
      if (!busca) return NextResponse.json({ ok: true, url: null, motivo: "sem busca" });
      const pexels = process.env.PEXELS_API_KEY?.trim();
      const pixabay = process.env.PIXABAY_API_KEY?.trim();
      if (pexels) {
        const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(busca)}&orientation=portrait&per_page=5`, { headers: { Authorization: pexels }, cache: "no-store" });
        const j = (await r.json().catch(() => ({}))) as { photos?: { src: { large2x?: string; portrait?: string } }[] };
        const foto = j.photos?.[0];
        if (foto) return NextResponse.json({ ok: true, url: foto.src.portrait ?? foto.src.large2x ?? null, fonte: "pexels" });
      }
      if (pixabay) {
        const r = await fetch(`https://pixabay.com/api/?key=${pixabay}&q=${encodeURIComponent(busca)}&image_type=photo&orientation=vertical&safesearch=true&per_page=5`, { cache: "no-store" });
        const j = (await r.json().catch(() => ({}))) as { hits?: { largeImageURL?: string }[] };
        const url = j.hits?.[0]?.largeImageURL ?? null;
        if (url) return NextResponse.json({ ok: true, url, fonte: "pixabay" });
      }
      return NextResponse.json({ ok: true, url: null, motivo: pexels || pixabay ? "nenhuma imagem encontrada" : "banco de imagens não configurado" });
    }

    if (acao === "status") {
      const id = String(b.id ?? "");
      const atual = await obterJob(id);
      if (!atual) return NextResponse.json({ ok: false, error: "job não encontrado" }, { status: 404 });
      // pausaram (ou tiraram da fila) enquanto o PC editava: o que o editor mandar depois disso não vale
      if (atual.status !== "processando" && (["excluido", "descartado"].includes(atual.status) || (await edicaoPausada()))) return NextResponse.json({ ok: true, ignorado: true });
      if (Array.isArray(b.cortes)) {
        await dividirCortes(id, b.cortes as Parameters<typeof dividirCortes>[1]);
        return NextResponse.json({ ok: true });
      }
      const campos = b as Parameters<typeof atualizarJob>[1];
      await atualizarJob(id, {
        status: campos.status,
        plano: campos.plano,
        saida_url: campos.saida_url,
        capa_url: campos.capa_url,
        legenda: campos.legenda,
        revisao: campos.revisao,
        nota_ia: campos.nota_ia,
        erro: campos.erro === undefined ? undefined : campos.erro ? String(campos.erro).slice(0, 500) : null,
        log: campos.log === undefined ? undefined : String(campos.log).slice(-4000),
        tentativas: campos.tentativas,
        avisado: campos.status === "aguardando" || campos.status === "erro" ? false : undefined,
        ajuste: campos.status === "aguardando" ? null : undefined,
      });
      if (campos.status === "aguardando") {
        await marcarTempoEdicao(id).catch(() => {});
        if (Array.isArray(b.variacoes) && b.variacoes.length) await criarVariacoes(id, b.variacoes as Parameters<typeof criarVariacoes>[1]).catch(() => 0);
        await aposEntrega(id);
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: "ação desconhecida" }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
