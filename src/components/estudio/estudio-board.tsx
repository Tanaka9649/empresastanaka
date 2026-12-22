"use client";
import { EditorFluxos } from "./editor-fluxo";
import { CapaControles, type CapaLayout } from "./capa-editor";
import { EquipeEstudio } from "./equipe";
import { Calendario } from "./calendario";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, Bot, Clapperboard, CalendarClock, Check, CheckCircle2, ChevronDown, ChevronUp, Cpu, Download, FolderOpen, Image as ImageIcon, KeyRound, Layers, Loader2, Palette, Pencil, Sparkles,
  Pause, Play, RefreshCw, RotateCcw, Scissors, Send, Settings2, ThumbsUp, Trash2, Wand2, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Fonte = { drive_id: string; nome: string; papel: string };
type Job = {
  id: string; account_slug: string; fluxo: "cortes" | "noticias" | "react"; titulo: string; agendado_para: string | null; status: string;
  fontes: Fonte[]; parent_id: string | null; corte: { inicio: number; fim: number; motivo?: string; nota?: number; texto?: string } | null; saida_url: string | null; capa_url: string | null;
  legenda: string | null; contas?: string[] | null; plano?: unknown; revisao: { nota?: number; problemas?: string[]; resumo?: string; atencao?: boolean; gancho?: { nota?: number; motivo?: string; sugestao?: string } | null; final?: { nota?: number; motivo?: string } | null } | null; legendas?: Record<string, string> | null; nota_ia: number | null;
  ajuste: string | null; vizard: Record<string, { status: string; erro?: string }>; erro: string | null; log: string | null; created_at: string; updated_at: string;
  opcoes?: Opcoes | null; worker_em?: string | null;
};
type Opcoes = { modeloEstilo?: string | null; modeloCapa?: string | null; variacoes?: number; variar?: "titulo" | "estilo"; cortes?: number | "max" | null; aprovarCortes?: boolean; obs?: string | null; elaborada?: boolean; edicao_s?: number; variacao_de?: string; rotulo?: string; limpar?: string | null };
type Modelo = { id: string; nome: string; config: Record<string, unknown> };
type Estilo = { cor: string; corTexto: string; fundo: string; logoUrl: string | null; legendaPos: "baixo" | "meio"; cta: string; barraProgresso: boolean; zoom: boolean; reactLayout: "empilhado" | "pip" };
type Config = { pastas: Record<string, string>; estilo: Estilo; contas_vizard: string[]; intervalo_dias: number; scan_em: string | null; pausado?: boolean; padroes?: Opcoes };
type Status = { drive: boolean; saEmail: string | null; saErro?: string | null; vizard: boolean; pexels: boolean; worker: boolean; ultimoWorker: string | null; pausado?: boolean; editorAtualizado?: boolean; claude?: { usd: number; pedidos: number; teto: number } | null; ia?: { provedor: "gemini" | "chatgpt"; modelos: { modelo: string; pedidos: number; recusados: number }[] } | null };
type ContaVizard = { id: string; platform: string; username?: string; page?: string; status?: string };

const FLUXOS = [
  { id: "cortes", nome: "Cortes de live/palestra", pasta: "Cortes", icon: Scissors },
  { id: "noticias", nome: "Notícias", pasta: "Notícias", icon: FolderOpen },
  { id: "react", nome: "React a virais", pasta: "Viral", icon: Wand2 },
] as const;

const ETAPAS = [
  { id: "fonte", nome: "Drive", desc: "pasta da empresa", st: ["novo", "recebido"] },
  { id: "editar", nome: "Editar no PC", desc: "Whisper + Remotion", st: ["processando", "editar", "ajuste"] },
  { id: "revisao", nome: "Revisão IA", desc: "nota 0–10", st: [] as string[] },
  { id: "aprovar", nome: "Aprovação", desc: "você + WhatsApp", st: ["aguardando"] },
  { id: "publicar", nome: "Publicação", desc: "todas as redes", st: ["agendado", "publicando", "publicado"] },
];

const STATUS: Record<string, { label: string; cls: string }> = {
  novo: { label: "Esperando você iniciar", cls: "bg-sky-500/15 text-sky-600" },
  corte: { label: "Corte para aprovar", cls: "bg-sky-500/15 text-sky-600" },
  recebido: { label: "Na fila", cls: "bg-muted text-muted-foreground" },
  editar: { label: "Na fila", cls: "bg-muted text-muted-foreground" },
  ajuste: { label: "Ajustando", cls: "bg-amber-500/15 text-amber-600" },
  processando: { label: "Editando no PC…", cls: "bg-sky-500/15 text-sky-600" },
  dividido: { label: "Dividido em cortes", cls: "bg-muted text-muted-foreground" },
  aguardando: { label: "Aguardando você", cls: "bg-violet-500/15 text-violet-600" },
  agendado: { label: "Agendado", cls: "bg-sky-500/15 text-sky-600" },
  publicando: { label: "Publicando…", cls: "bg-amber-500/15 text-amber-600" },
  publicado: { label: "Publicado", cls: "bg-emerald-500/15 text-emerald-600" },
  erro: { label: "Erro", cls: "bg-rose-500/15 text-rose-600" },
  descartado: { label: "Descartado", cls: "bg-muted text-muted-foreground line-through" },
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "sem horário");
const paraInput = (iso: string | null) => {
  const d = iso ? new Date(iso) : new Date(Date.now() + 3600_000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const atras = (iso: string | null) => {
  if (!iso) return "nunca";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "agora" : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`;
};

type Empresa = { slug: string; nome: string; ligada: boolean };

/** Estúdio com seletor de empresa: cada empresa tem as suas pastas no Drive, os seus fluxos (com o seu estilo) e a sua fila. */
export function EstudioBoard({ jobInicial }: { jobInicial?: string }) {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [conta, setConta] = useState<string | null>(null);
  useEffect(() => {
    fetch(`/api/esteira?empresas=1${jobInicial ? `&job=${encodeURIComponent(jobInicial)}` : ""}`, { cache: "no-store" }).then((r) => r.json()).then((j) => {
      const lista: Empresa[] = j.ok ? j.empresas : [];
      setEmpresas(lista);
      let guardada: string | null = null;
      try { guardada = window.localStorage.getItem("estudio-empresa"); } catch {}
      const existe = (s: string | null) => !!s && lista.some((e) => e.slug === s);
      setConta(existe(j.doJob) ? j.doJob : existe(guardada) ? guardada : lista.find((e) => e.ligada)?.slug ?? "cp");
    }).catch(() => setConta("cp"));
  }, [jobInicial]);
  const escolher = (s: string) => { setConta(s); try { window.localStorage.setItem("estudio-empresa", s); } catch {} };
  if (!conta) return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;
  const atual = empresas.find((e) => e.slug === conta);
  return (
    <div className="space-y-4">
      {empresas.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Empresa</span>
          {empresas.filter((e) => e.ligada || e.slug === conta).map((e) => (
            <button key={e.slug} type="button" onClick={() => escolher(e.slug)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${e.slug === conta ? "border-foreground/40 bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{e.nome}</button>
          ))}
          {empresas.some((e) => !e.ligada && e.slug !== conta) && (
            <select value="" onChange={(ev) => ev.target.value && escolher(ev.target.value)} className="h-8 rounded-full border bg-background px-3 text-xs text-muted-foreground">
              <option value="">+ Ligar outra empresa…</option>
              {empresas.filter((e) => !e.ligada && e.slug !== conta).map((e) => <option key={e.slug} value={e.slug}>{e.nome}</option>)}
            </select>
          )}
        </div>
      )}
      {atual && !atual.ligada && (
        <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm">
          <b>{atual.nome}</b> ainda não está ligada no Estúdio. Em <b>Configurar</b>, clique em criar as pastas no Drive. Depois monte o estilo dela no fluxo abaixo e clique em <b>Salvar</b>: ele só vale para os vídeos colocados nas pastas dessa empresa.
        </div>
      )}
      <EstudioEmpresa key={conta} conta={conta} nomeEmpresa={atual?.nome ?? conta} jobInicial={jobInicial} />
    </div>
  );
}

function EstudioEmpresa({ jobInicial, conta, nomeEmpresa }: { jobInicial?: string; conta: string; nomeEmpresa: string }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [papel, setPapel] = useState<string>("dono");
  const [st, setSt] = useState<Status | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; msg: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [config, setConfig] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [contasVz, setContasVz] = useState<ContaVizard[] | null>(null);
  const [aberto, setAberto] = useState<string | null>(jobInicial ?? null);
  const [aba, setAba] = useState<"cortes" | "noticias" | "react">("react");
  const [contasPadrao, setContasPadrao] = useState<Record<string, string[]>>({});
  const [modelos, setModelos] = useState<{ estilo: Modelo[]; capa: Modelo[] }>({ estilo: [], capa: [] });
  const carregarModelos = useCallback(() => {
    fetch("/api/esteira/modelos?tipo=todos", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j.ok) setModelos({ estilo: j.estilo ?? [], capa: j.capa ?? [] }); }).catch(() => {});
  }, []);
  useEffect(() => { carregarModelos(); }, [carregarModelos]);

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/esteira?conta=${conta}`, { cache: "no-store" });
    const j = await r.json();
    if (j.ok) {
      setJobs(j.jobs);
      setCfg(j.config);
      if (j.contasPadrao) setContasPadrao(j.contasPadrao);
      if (j.papel) setPapel(j.papel);
      setSt(j.status);
    }
    setCarregando(false);
  }, [conta]);

  // contas da Vizard para escolher onde postar na aprovação (carrega uma vez quando há vídeo esperando)
  const temPendente = jobs.some((j) => j.status === "aguardando");
  useEffect(() => {
    if (!temPendente || contasVz) return;
    fetch("/api/esteira", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "contas_vizard", conta }) })
      .then((r) => r.json()).then((j) => { if (j.ok && j.contas) setContasVz(j.contas); }).catch(() => {});
  }, [temPendente, contasVz, conta]);

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 20_000);
    return () => clearInterval(t);
  }, [carregar]);

  async function acao(nome: string, body: Record<string, unknown> = {}, ok?: string) {
    setOcupado(nome + (body.id ?? ""));
    setAviso(null);
    try {
      const r = await fetch("/api/esteira", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: nome, conta, ...body }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Falhou");
      if (ok) setAviso({ tipo: "ok", msg: ok });
      await carregar();
      return j;
    } catch (e) {
      setAviso({ tipo: "erro", msg: e instanceof Error ? e.message : "Falhou" });
      return null;
    } finally {
      setOcupado(null);
    }
  }

  const visiveis = jobs.filter((j) => j.status !== "dividido" && j.status !== "descartado");
  const pendentes = visiveis.filter((j) => j.status === "aguardando");
  const contagem = useMemo(() => {
    const c: Record<string, Record<string, number>> = {};
    for (const f of FLUXOS) c[f.id] = Object.fromEntries(ETAPAS.map((e) => [e.id, 0]));
    for (const j of visiveis) {
      const e = ETAPAS.find((x) => x.st.includes(j.status));
      if (e && c[j.fluxo]) c[j.fluxo][e.id]++;
    }
    return c;
  }, [visiveis]);

  const pausado = !!st?.pausado || !!cfg?.pausado;
  const naFila = visiveis.filter((j) => ["recebido", "editar", "ajuste"].includes(j.status)).length;
  const editando = visiveis.filter((j) => j.status === "processando").length;
  const podePausar = papel === "dono" || papel === "aprovar";
  const pcOnline = st?.ultimoWorker ? Date.now() - new Date(st.ultimoWorker).getTime() < 5 * 60_000 : false;
  const configIncompleta = !cfg?.pastas.cortes || !cfg?.contas_vizard.length || !st?.ultimoWorker;
  const mostrarConfig = config || configIncompleta;

  if (carregando) return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;

  return (
    <div className="space-y-6">
      {aviso && (
        <div className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${aviso.tipo === "ok" ? "border-emerald-500/30 bg-emerald-500/10" : "border-rose-500/30 bg-rose-500/10"}`}>
          <span>{aviso.msg}</span>
          <button onClick={() => setAviso(null)}><X className="h-4 w-4" /></button>
        </div>
      )}

      {pausado && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <span className="flex items-center gap-2"><Pause className="h-4 w-4" /> <b>Edição pausada em todas as empresas.</b> O PC não pega vídeo novo{naFila ? ` (${naFila} na fila esperando)` : ""}. Aprovação e postagens agendadas continuam normais.</span>
          {podePausar && (
            <Button size="sm" disabled={ocupado === "pausar_edicao"} onClick={() => acao("pausar_edicao", { pausar: false }, "Edição retomada. O PC volta a pegar os vídeos da fila.")}>
              <Play className="mr-1.5 h-4 w-4" /> Retomar edição
            </Button>
          )}
        </div>
      )}

      {/* Situação das conexões */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Situacao ok={!!st?.drive && !!cfg?.pastas.cortes} titulo="Google Drive" texto={!st?.drive ? "falta configurar a service account" : !cfg?.pastas.cortes ? "pastas ainda não criadas" : `varrido ${atras(cfg.scan_em)}`} />
        <Situacao ok={pcOnline} aviso={!!st?.worker && !pcOnline} titulo="PC (editor)" texto={!st?.worker ? "não conectado" : pcOnline ? (st.editorAtualizado ? "ligado · atualizado" : "ligado · versão antiga") : `visto ${atras(st.ultimoWorker)}`} icon={Cpu} />
        <Situacao ok={!!st?.vizard && !!cfg?.contas_vizard.length} titulo="Publicação" texto={!st?.vizard ? "falta a chave da Vizard ou do Upload-Post" : cfg?.contas_vizard.length ? `${cfg.contas_vizard.length} conta(s) escolhida(s)` : "escolha as contas"} icon={Send} />
        <Situacao ok={!!st?.pexels} aviso={!st?.pexels} titulo="Banco de imagens" texto={st?.pexels ? "ligado" : "opcional: falta a chave"} icon={Palette} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setConfig((v) => !v)}><Settings2 className="mr-1.5 h-4 w-4" /> Configurar</Button>
        <Button variant="outline" size="sm" disabled={!cfg?.pastas.cortes || ocupado === "sincronizar"} onClick={() => acao("sincronizar", {}, "Drive verificado.")}>
          {ocupado === "sincronizar" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />} Verificar Drive agora
        </Button>
        {podePausar && !pausado && (
          <Button variant="outline" size="sm" disabled={ocupado === "pausar_edicao"}
            onClick={async () => {
              if (editando && !window.confirm(`O PC está editando ${editando} vídeo(s) agora. Ao pausar, essa edição é interrompida e recomeça do início quando você retomar. Pausar mesmo assim?`)) return;
              const j = await acao("pausar_edicao", { pausar: true });
              if (j) setAviso({ tipo: "ok", msg: j.voltaram ? `Edição pausada. ${j.voltaram} vídeo(s) que estavam em edição voltaram para a fila; o PC para em alguns segundos.` : "Edição pausada. O PC não pega vídeo novo até você retomar." });
            }}>
            {ocupado === "pausar_edicao" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Pause className="mr-1.5 h-4 w-4" />} Pausar edição
          </Button>
        )}
        {cfg?.pastas.empresa && (
          <a href={`https://drive.google.com/drive/folders/${cfg.pastas.empresa}`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm"><FolderOpen className="mr-1.5 h-4 w-4" /> Abrir pastas de {nomeEmpresa}</Button>
          </a>
        )}
      </div>

      {!!st?.worker && st.editorAtualizado === false && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <span><b>O editor do PC está na versão antiga.</b> Capa sem legenda, modelo de capa automático, variações, pausa rápida e a correção do .MOV só funcionam depois de atualizar: baixe o ZIP, substitua a pasta do editor e abra de novo.</span>
          <a href="/downloads/farol-worker.zip"><Button size="sm" variant="outline"><Download className="mr-1.5 h-4 w-4" /> Baixar editor novo</Button></a>
        </div>
      )}

      <Panorama jobs={jobs} pausado={pausado} pcOnline={pcOnline} ia={st?.ia ?? null} claude={st?.claude ?? null} />

      <NovosVideos pastaRefs={cfg?.pastas.referencias ?? null} claude={st?.claude ?? null} jobs={visiveis.filter((j) => j.status === "novo")} modelos={modelos} padroes={cfg?.padroes ?? {}} pode={podePausar} ocupado={ocupado} pausado={pausado}
        media={mediaEdicao(jobs)} onIniciar={(ids, opcoes) => acao("iniciar", { ids, opcoes }, pausado ? "Vídeos liberados. Eles entram na edição quando você retomar (a edição está pausada)." : "Vídeos liberados para edição.")}
        onExcluir={(id) => acao("excluir", { id }, "Vídeo excluído da esteira.")} />

      <CortesParaAprovar jobs={jobs} pode={podePausar} ocupado={ocupado} media={mediaEdicao(jobs)}
        onDecidir={(aprovar, recusar) => acao("cortes", { aprovar, recusar }, `${aprovar.length} corte(s) liberado(s) para edição${recusar.length ? ` e ${recusar.length} descartado(s)` : ""}.`)} />

      {papel === "dono" && mostrarConfig && cfg && st && (
        <Configuracao
          nome={nomeEmpresa} cfg={cfg} st={st} token={token} contasVz={contasVz} ocupado={ocupado}
          onPastas={() => acao("preparar_pastas", {}, "Pastas criadas no Drive.")}
          onToken={async () => { const j = await acao("token_worker"); if (j?.token) setToken(j.token); }}
          onContasVz={async () => { const j = await acao("contas_vizard"); if (j?.contas) setContasVz(j.contas); }}
          onSalvar={(d) => acao("config", d, "Configuração salva.")}
        />
      )}

      {/* Fluxos editáveis */}
      <EditorFluxos conta={conta} />
      {papel === "dono" && <EquipeEstudio />}

      <Calendario jobs={jobs} podeMover={papel === "dono" || papel === "aprovar"}
        onAbrir={(id) => document.getElementById(`job-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
        onMover={(id, agendado_para) => acao("reagendar", { id, agendado_para }, "Data alterada.")} />

      {/* Aprovação */}
      <Card id="aprovacao">
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ThumbsUp className="h-4 w-4" /> Aguardando sua aprovação ({pendentes.length})</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 items-start gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {!pendentes.length && <p className="col-span-full text-sm text-muted-foreground">Nenhum vídeo esperando. Assim que o PC terminar uma edição, ele aparece aqui e você recebe no WhatsApp.</p>}
          {pendentes.map((j) => <Aprovar key={j.id} job={j} modeloCapa={modelos.capa.find((m) => m.id === (j.opcoes?.modeloCapa ?? cfg?.padroes?.modeloCapa))?.config ?? null} aoSalvarModelo={carregarModelos} editorAtualizado={st?.editorAtualizado} ocupado={ocupado} acao={acao} destacado={aberto === j.id} contasVz={contasVz} padrao={contasPadrao[j.fluxo] ?? cfg?.contas_vizard ?? []} conta={conta} logoUrl={cfg?.estilo?.logoUrl ?? null} recarregar={carregar} />)}
        </CardContent>
      </Card>

      {/* Esteira */}
      <Card>
        <CardHeader><CardTitle className="text-base">Esteira</CardTitle></CardHeader>
        <CardContent className="divide-y">
          {!visiveis.length && <p className="text-sm text-muted-foreground">Nada ainda. Coloque um vídeo numa das pastas de {nomeEmpresa} no Drive.</p>}
          {visiveis.filter((j) => j.status !== "aguardando" && j.status !== "corte" && j.status !== "novo").map((j) => {
            const s0 = STATUS[j.status] ?? { label: j.status, cls: "bg-muted" };
            // com a edição pausada, "na fila" quer dizer parado: deixa isso escrito para não parecer que está rodando
            const s = pausado && ["recebido", "editar", "ajuste"].includes(j.status) ? { label: "Parado · edição pausada", cls: "bg-amber-500/15 text-amber-600" } : s0;
            const fl = FLUXOS.find((f) => f.id === j.fluxo);
            return (
              <div key={j.id} id={`job-${j.id}`} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                {j.capa_url ? <img src={j.capa_url} alt="" className="h-14 w-8 rounded object-cover" /> : <div className="flex h-14 w-8 items-center justify-center rounded bg-muted">{fl && <fl.icon className="h-3.5 w-3.5 text-muted-foreground" />}</div>}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{j.titulo}</div>
                  <div className="text-xs text-muted-foreground">{fl?.nome} · {fmt(j.agendado_para)}{j.nota_ia != null ? ` · nota IA ${j.nota_ia}` : ""}</div>
                  {j.erro && <div className="mt-1 text-xs text-rose-600">{j.erro}</div>}
                  {j.status === "publicado" && Object.keys(j.vizard ?? {}).length > 0 && <div className="mt-1 text-xs text-emerald-600">Publicado em {Object.keys(j.vizard).length} conta(s)</div>}
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs ${s.cls}`}>{s.label}</span>
                {j.saida_url && <a href={j.saida_url} target="_blank" rel="noreferrer" className="text-xs underline">ver vídeo</a>}
                {j.status === "erro" && <Button size="sm" variant="outline" disabled={!!ocupado} onClick={() => acao("tentar_de_novo", { id: j.id }, "Voltou para a fila.")}><RotateCcw className="mr-1 h-3.5 w-3.5" /> Tentar de novo</Button>}
                {j.status === "agendado" && <Button size="sm" variant="ghost" disabled={!!ocupado} onClick={() => acao("cancelar_agendamento", { id: j.id }, "Voltou para aprovação.")}>Cancelar</Button>}
                <Button size="sm" variant="ghost" title="Excluir da esteira" disabled={!!ocupado} onClick={() => { if (confirm(`Excluir "${j.titulo}" da esteira?${j.status === "agendado" ? " O agendamento será cancelado." : ""} O arquivo original continua no Drive.`)) acao("excluir", { id: j.id }, "Vídeo excluído da esteira."); }}><Trash2 className="h-3.5 w-3.5 text-rose-500" /></Button>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------- Panorama e novos vídeos ---------- */

const PRONTO = ["aguardando", "agendado", "publicando", "publicado"];
const tempo = (s: number) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1).replace(".", ",")} h`);
/** Média do tempo de edição dos últimos vídeos (em segundos), ou null se ainda não há registro. */
function mediaEdicao(jobs: Job[]) {
  const t = jobs.map((j) => Number(j.opcoes?.edicao_s)).filter((n) => n > 0).slice(0, 20);
  return t.length ? t.reduce((a, b) => a + b, 0) / t.length : null;
}

function Panorama({ jobs, pausado, pcOnline, ia, claude }: { jobs: Job[]; pausado: boolean; pcOnline: boolean; ia: Status["ia"]; claude: Status["claude"] }) {
  const vivos = jobs.filter((j) => j.status !== "descartado");
  const conta = (st: string[]) => vivos.filter((j) => st.includes(j.status)).length;
  const fila = conta(["recebido", "editar", "ajuste"]);
  const editando = vivos.filter((j) => j.status === "processando");
  const medida = mediaEdicao(jobs);
  const media = medida ?? 240; // sem histórico ainda: 4 min por vídeo como estimativa inicial
  const paraAprovar = conta(["corte"]);
  const originais = vivos.filter((j) => j.status === "dividido").map((pai) => {
    const filhos = vivos.filter((f) => f.parent_id === pai.id && !f.opcoes?.variacao_de);
    return { pai, total: filhos.length, prontos: filhos.filter((f) => PRONTO.includes(f.status)).length, erro: filhos.filter((f) => f.status === "erro").length, andando: filhos.some((f) => ["editar", "ajuste", "processando", "erro"].includes(f.status)) };
  }).filter((o) => o.total && (o.andando || Date.now() - new Date(o.pai.updated_at).getTime() < 2 * 86400_000)).slice(0, 6);
  const Num = ({ n, t, cls = "" }: { n: React.ReactNode; t: string; cls?: string }) => (
    <div className="rounded-lg border px-3 py-2"><div className={`text-xl font-semibold leading-6 ${cls}`}>{n}</div><div className="text-[11px] text-muted-foreground">{t}</div></div>
  );
  const usoIa = ia?.provedor === "gemini" ? ia.modelos.reduce((a, m) => a + m.pedidos, 0) : null;
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="flex flex-wrap items-center gap-2 text-base">
        <Clapperboard className="h-4 w-4" /> Produção
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-normal ${pausado ? "bg-amber-500/15 text-amber-600" : editando.length ? "bg-sky-500/15 text-sky-600" : "bg-muted text-muted-foreground"}`}>
          {pausado ? "pausada" : editando.length ? "editando agora" : !pcOnline ? "PC desligado" : fila ? "na fila" : "parada: nada na fila"}
        </span>
      </CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          <Num n={conta(["novo"]) + paraAprovar} t={paraAprovar ? `esperando você (${paraAprovar} corte(s) para aprovar)` : "esperando você iniciar"} cls={conta(["novo"]) + paraAprovar ? "text-sky-500" : ""} />
          <Num n={fila} t="na fila do PC" />
          <Num n={editando.length} t="editando agora" />
          <Num n={conta(["aguardando"])} t="aguardando aprovação" cls={conta(["aguardando"]) ? "text-violet-500" : ""} />
          <Num n={conta(["erro"])} t="com erro" cls={conta(["erro"]) ? "text-rose-500" : ""} />
          <Num n={`${medida ? "" : "~"}${tempo(media)}`} t={medida ? "tempo médio por vídeo" : "por vídeo (estimativa)"} />
          <Num n={fila + editando.length ? `~${tempo(media * (fila + editando.length))}` : "—"} t={fila + editando.length ? `para terminar · ${new Date(Date.now() + media * (fila + editando.length) * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "para terminar a fila"} />
        </div>
        {editando.map((j) => (
          <p key={j.id} className="text-xs text-muted-foreground"><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />Editando “{j.titulo}”{j.worker_em ? ` há ${tempo((Date.now() - new Date(j.worker_em).getTime()) / 1000)}` : ""}{medida ? ` (a média é ${tempo(medida)})` : ""}</p>
        ))}
        {!!originais.length && (
          <div className="space-y-2">
            {originais.map((o) => (
              <div key={o.pai.id} className="text-xs">
                <div className="flex justify-between gap-2"><span className="truncate font-medium">{o.pai.titulo}</span><span className="shrink-0 text-muted-foreground">{o.prontos} de {o.total} cortes prontos{o.erro ? ` · ${o.erro} com erro` : ""}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(o.prontos / o.total) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-muted-foreground">
          {ia?.provedor === "gemini"
            ? `IA do Estúdio: Gemini (gratuito) · ${usoIa} pedido(s) hoje${ia.modelos.length ? ` (${ia.modelos.map((m) => `${m.modelo}: ${m.pedidos}${m.recusados ? `, ${m.recusados} recusado(s) por limite` : ""}`).join(" · ")})` : ""}. O limite volta todo dia por volta das 5h.`
            : "IA do Estúdio: assinatura do ChatGPT (Hermes)."}
          {!medida && " O tempo por vídeo é uma estimativa de 4 min; passa a ser a média real depois dos primeiros vídeos editados com o editor do PC atualizado."}
          {pausado && fila ? " A previsão conta a partir de quando você retomar a edição." : ""}
          {claude ? ` Edição elaborada (Claude): US$ ${claude.usd.toFixed(2)} de US$ ${claude.teto} neste mês, em ${claude.pedidos} pedido(s).` : ""}
        </p>
      </CardContent>
    </Card>
  );
}

const mmss = (s: number) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}` : Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Cortes que a IA propôs e ainda não foram editados: você escolhe quais o PC edita. */
function CortesParaAprovar(p: { jobs: Job[]; pode: boolean; ocupado: string | null; media: number | null; onDecidir: (aprovar: string[], recusar: string[]) => void }) {
  const cortes = p.jobs.filter((j) => j.status === "corte");
  const [fora, setFora] = useState<string[]>([]);
  if (!cortes.length) return null;
  const grupos = new Map<string, Job[]>();
  for (const c of cortes) grupos.set(c.parent_id ?? c.id, [...(grupos.get(c.parent_id ?? c.id) ?? []), c]);
  const marcados = cortes.filter((c) => !fora.includes(c.id));
  const seg = (p.media ?? 240) * marcados.length;
  return (
    <Card className="border-sky-500/40">
      <CardHeader className="pb-3"><CardTitle className="text-base">Cortes para aprovar ({cortes.length}) — escolha o que o PC edita</CardTitle>
        <p className="text-xs text-muted-foreground">A IA achou estes trechos. Desmarque os que não quer: só os marcados são editados; os outros são descartados.</p></CardHeader>
      <CardContent className="space-y-4">
        {[...grupos.entries()].map(([pai, lista]) => {
          const orig = p.jobs.find((j) => j.id === pai);
          const ordenados = [...lista].sort((a, b) => (a.corte?.inicio ?? 0) - (b.corte?.inicio ?? 0));
          return (
            <div key={pai} className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-semibold">{orig?.titulo ?? "Vídeo"} · {lista.length} corte(s) encontrado(s)</span>
                <span className="flex gap-3 text-muted-foreground"><button type="button" className="underline" onClick={() => setFora(fora.filter((x) => !lista.some((l) => l.id === x)))}>marcar todos</button><button type="button" className="underline" onClick={() => setFora([...new Set([...fora, ...lista.map((l) => l.id)])])}>desmarcar todos</button></span></div>
              <div className="divide-y rounded-lg border">
                {ordenados.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-start gap-3 px-3 py-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={!fora.includes(c.id)} onChange={(e) => setFora(e.target.checked ? fora.filter((x) => x !== c.id) : [...fora, c.id])} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2"><span className="font-medium">{c.titulo}</span>
                        {c.corte && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{mmss(c.corte.inicio)} – {mmss(c.corte.fim)} · {Math.round(c.corte.fim - c.corte.inicio)} s</span>}
                        {c.corte?.nota ? <span className={`rounded-full px-2 py-0.5 text-[11px] ${c.corte.nota >= 7 ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>nota {c.corte.nota}</span> : null}</span>
                      {c.corte?.motivo && <span className="block text-xs text-muted-foreground">{c.corte.motivo}</span>}
                      {c.corte?.texto && <span className="mt-0.5 block text-[11px] italic text-muted-foreground">“{c.corte.texto}{c.corte.texto.length >= 370 ? "…" : ""}”</span>}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
        {p.pode
          ? <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={!!p.ocupado || !cortes.length} onClick={() => { const rec = cortes.filter((c) => fora.includes(c.id)).map((c) => c.id); if (!marcados.length && !confirm("Descartar todos os cortes propostos?")) return; p.onDecidir(marcados.map((c) => c.id), rec); }}>
                {p.ocupado === "cortes" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Scissors className="mr-1.5 h-4 w-4" />} Editar {marcados.length} corte(s){cortes.length - marcados.length ? ` e descartar ${cortes.length - marcados.length}` : ""}
              </Button>
              {!!marcados.length && <span className="text-xs text-muted-foreground">Tempo estimado de PC: ~{tempo(seg)}{p.media ? "" : " (estimativa de 4 min por corte)"}.</span>}
            </div>
          : <p className="text-xs text-muted-foreground">Só quem pode aprovar libera os cortes.</p>}
      </CardContent>
    </Card>
  );
}

function NovosVideos(p: { pastaRefs: string | null; claude: Status["claude"]; jobs: Job[]; modelos: { estilo: Modelo[]; capa: Modelo[] }; padroes: Opcoes; pode: boolean; pausado: boolean; ocupado: string | null; media: number | null;
  onIniciar: (ids: string[], o: Opcoes) => void; onExcluir: (id: string) => void }) {
  const [fora, setFora] = useState<string[]>([]);
  const [o, setO] = useState<Opcoes>({ modeloEstilo: p.padroes.modeloEstilo ?? null, modeloCapa: p.padroes.modeloCapa ?? null, variacoes: p.padroes.variacoes ?? 0, variar: p.padroes.variar ?? "titulo", cortes: p.padroes.cortes ?? null, aprovarCortes: p.padroes.aprovarCortes ?? true, elaborada: false, obs: "" });
  const [obsAberta, setObsAberta] = useState(false);
  const temCortes = p.jobs.some((j) => j.fluxo === "cortes");
  if (!p.jobs.length) return null;
  const marcados = p.jobs.filter((j) => !fora.includes(j.id));
  const n = Number(o.variacoes) || 0;
  const outrosEstilos = p.modelos.estilo.filter((m) => m.id !== o.modeloEstilo).length;
  const versoes = 1 + (o.variar === "estilo" ? Math.min(n, outrosEstilos) : n);

  // Opção em formato de "pílula": rótulo pequeno + valor. As explicações ficam na dica (passe o mouse), não na tela.
  const pilula = "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs transition";
  const Escolha = ({ icon: Icon, rotulo, dica, valor, onChange, children, ativo }: { icon: React.ComponentType<{ className?: string }>; rotulo: string; dica: string; valor: string; onChange: (v: string) => void; children: React.ReactNode; ativo?: boolean }) => (
    <label title={dica} className={`${pilula} cursor-pointer ${ativo ? "border-emerald-500/50 bg-emerald-500/10" : "hover:border-foreground/30"}`}>
      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <span className="text-muted-foreground">{rotulo}</span>
      <select value={valor} onChange={(e) => onChange(e.target.value)} className="max-w-[190px] cursor-pointer truncate bg-transparent font-medium outline-none [&>option]:bg-background">{children}</select>
    </label>
  );
  const Chave = ({ icon: Icon, rotulo, dica, ligado, onClick }: { icon: React.ComponentType<{ className?: string }>; rotulo: string; dica: string; ligado: boolean; onClick: () => void }) => (
    <button type="button" title={dica} onClick={onClick} className={`${pilula} ${ligado ? "border-emerald-500/50 bg-emerald-500/10 font-medium" : "text-muted-foreground hover:border-foreground/30"}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" /> {rotulo}
      <span className={`ml-0.5 h-1.5 w-1.5 rounded-full ${ligado ? "bg-emerald-500" : "bg-muted-foreground/40"}`} />
    </button>
  );

  return (
    <Card>
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold">Novos vídeos <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-medium text-sky-500">{p.jobs.length}</span></h3>
            <p className="text-xs text-muted-foreground">Esperando o seu OK. Nada é editado antes de você iniciar.</p>
          </div>
          {p.pode
            ? <Button size="sm" disabled={!marcados.length || !!p.ocupado} onClick={() => p.onIniciar(marcados.map((j) => j.id), o)}>
                {p.ocupado === "iniciar" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Play className="mr-1.5 h-4 w-4" />} Iniciar edição{marcados.length > 1 ? ` (${marcados.length})` : ""}
              </Button>
            : <span className="text-xs text-muted-foreground">Só quem pode aprovar inicia a edição.</span>}
        </div>

        {/* vídeos: clique para marcar ou desmarcar */}
        <div className="flex flex-wrap gap-2">
          {p.jobs.map((j) => {
            const fl = FLUXOS.find((f) => f.id === j.fluxo);
            const on = !fora.includes(j.id);
            return (
              <div key={j.id} className={`group flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${on ? "border-emerald-500/50 bg-emerald-500/5" : "opacity-60"}`}>
                <button type="button" onClick={() => setFora(on ? [...fora, j.id] : fora.filter((x) => x !== j.id))} className="flex items-center gap-2 text-left" title={on ? "Clique para deixar de fora desta vez" : "Clique para incluir"}>
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${on ? "border-emerald-500 bg-emerald-500 text-black" : "border-muted-foreground/50"}`}>{on && <Check className="h-3 w-3" />}</span>
                  <span><span className="block max-w-[260px] truncate font-medium leading-5">{j.titulo}</span>
                    <span className="block text-[11px] text-muted-foreground">{fl?.nome ?? j.fluxo} · chegou {atras(j.created_at)}</span></span>
                </button>
                {p.pode && <button type="button" title="Excluir da esteira (o arquivo continua no Drive)" className="opacity-0 transition group-hover:opacity-100" onClick={() => { if (confirm(`Excluir "${j.titulo}" da esteira? O arquivo continua no Drive.`)) p.onExcluir(j.id); }}><Trash2 className="h-3.5 w-3.5 text-rose-500" /></button>}
              </div>
            );
          })}
        </div>

        {/* opções: valem para os vídeos marcados e ficam como padrão da empresa */}
        <div className="flex flex-wrap gap-2">
          {temCortes && (
            <>
              <Escolha icon={Scissors} rotulo="Cortes" dica="Quantos cortes tirar de cada vídeo. É um teto: se o vídeo só tiver 3 trechos bons, saem 3." ativo={o.cortes != null}
                valor={o.cortes == null ? "" : String(o.cortes)} onChange={(v) => setO({ ...o, cortes: v === "" ? null : v === "max" ? "max" : Number(v) })}>
                <option value="">os do fluxo</option><option value="max">o máximo possível</option>
                {[1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 40, 60].map((x) => <option key={x} value={x}>até {x}</option>)}
              </Escolha>
              <Chave icon={Check} rotulo="Aprovar cortes antes" ligado={o.aprovarCortes !== false} onClick={() => setO({ ...o, aprovarCortes: o.aprovarCortes === false })}
                dica="Ligado: a IA propõe os trechos (título, tempo e o que é dito) e o PC só edita os que você liberar. Evita gastar horas de PC em corte ruim." />
            </>
          )}
          <Escolha icon={Palette} rotulo="Estilo" dica="Modelo de estilo (legenda, título, cores) usado nestes vídeos." ativo={!!o.modeloEstilo} valor={o.modeloEstilo ?? ""} onChange={(v) => setO({ ...o, modeloEstilo: v || null })}>
            <option value="">o do fluxo</option>{p.modelos.estilo.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </Escolha>
          <Escolha icon={ImageIcon} rotulo="Capa" dica="Modelo de capa: a capa já sai nele. Crie modelos em “Editar capa” de um vídeo pronto." ativo={!!o.modeloCapa} valor={o.modeloCapa ?? ""} onChange={(v) => setO({ ...o, modeloCapa: v || null })}>
            <option value="">padrão</option>{p.modelos.capa.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </Escolha>
          <Escolha icon={Layers} rotulo="Variações" dica="Versões extras do mesmo corte para teste. Cada versão a mais aumenta o tempo de PC." ativo={n > 0} valor={String(n)} onChange={(v) => setO({ ...o, variacoes: Number(v) })}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((x) => <option key={x} value={x}>{x === 0 ? "nenhuma" : `+${x}`}</option>)}
          </Escolha>
          {n > 0 && (
            <Escolha icon={RefreshCw} rotulo="Muda" dica="O que muda entre as versões: o título (1 pedido de IA para todas) ou o estilo de legenda (sem IA, usa seus outros modelos salvos)." ativo valor={o.variar ?? "titulo"} onChange={(v) => setO({ ...o, variar: v as Opcoes["variar"] })}>
              <option value="titulo">o título</option><option value="estilo">o estilo de legenda</option>
            </Escolha>
          )}
          <Chave icon={Sparkles} rotulo="Edição elaborada" ligado={!!o.elaborada} onClick={() => setO({ ...o, elaborada: !o.elaborada })}
            dica="Paga: o Claude Sonnet planeja trocas de enquadramento, frases de impacto em letra grande e usa as imagens da pasta Referências. Custa centavos de dólar por corte." />
          <Chave icon={Pencil} rotulo={o.obs?.trim() ? "Observação escrita" : "Observação"} ligado={obsAberta || !!o.obs?.trim()} onClick={() => setObsAberta(!obsAberta)}
            dica="Regras para estes vídeos: a IA segue ao escolher os cortes e ao planejar a edição." />
        </div>

        {obsAberta && (
          <textarea autoFocus rows={2} value={o.obs ?? ""} onChange={(e) => setO({ ...o, obs: e.target.value.slice(0, 1500) })}
            placeholder="Regras para a IA. Ex.: cortes só sobre holding; não usar o trecho em que ele cita o cliente; começar por uma pergunta…" className="w-full rounded-xl border bg-background p-3 text-sm" />
        )}

        {/* uma linha só de contexto, e apenas quando importa */}
        {(o.elaborada || n > 0 || p.pausado) && (
          <div className="space-y-1 text-[11px] text-muted-foreground">
            {o.elaborada && (
              <p>Edição elaborada: {p.pastaRefs ? <>coloque as imagens na pasta <a className="underline" href={`https://drive.google.com/drive/folders/${p.pastaRefs}`} target="_blank" rel="noreferrer">Referências</a> antes de iniciar</> : "abra Configurar e clique em Conferir pastas para criar a pasta Referências"}
                {p.claude ? ` · gasto no mês: US$ ${p.claude.usd.toFixed(2)} de US$ ${p.claude.teto}` : ""}.</p>
            )}
            {n > 0 && <p>Cada corte sai em {versoes} versões{p.media ? ` (~${tempo(p.media * versoes)} de PC por corte)` : ""}.{o.variar === "estilo" && outrosEstilos < n ? ` Só há ${outrosEstilos} outro(s) modelo(s) de estilo salvo(s).` : ""}</p>}
            {p.pausado && <p>A edição está pausada: os vídeos iniciados ficam parados até você retomar.</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Situacao({ ok, aviso, titulo, texto, icon: Icon = FolderOpen }: { ok: boolean; aviso?: boolean; titulo: string; texto: string; icon?: typeof FolderOpen }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${ok ? "bg-emerald-500/15 text-emerald-600" : aviso ? "bg-amber-500/15 text-amber-600" : "bg-rose-500/15 text-rose-600"}`}>
        {ok ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
      </div>
      <div><div className="text-sm font-medium">{titulo}</div><div className="text-xs text-muted-foreground">{texto}</div></div>
    </div>
  );
}

function Aprovar({ job, ocupado, acao, destacado, contasVz, padrao, conta, logoUrl, recarregar, modeloCapa, aoSalvarModelo, editorAtualizado }: { job: Job; modeloCapa: Record<string, unknown> | null; aoSalvarModelo: () => void; editorAtualizado?: boolean; ocupado: string | null; acao: (n: string, b?: Record<string, unknown>, ok?: string) => Promise<unknown>; destacado: boolean; contasVz: ContaVizard[] | null; padrao: string[]; conta: string; logoUrl: string | null; recarregar: () => unknown }) {
  const pl = (job.plano ?? {}) as { titulo_capa?: string; capa_layout?: Partial<CapaLayout> | null; limpo_url?: string };
  const [contas, setContas] = useState<string[] | null>(job.contas?.length ? job.contas : null);
  const escolhidas = contas ?? padrao;
  const ativas = (contasVz ?? []).filter((c) => !c.status || !/not|disconn|expir|inativ/i.test(c.status));
  const alternar = (id: string) => setContas(escolhidas.includes(id) ? escolhidas.filter((x) => x !== id) : [...escolhidas, id]);
  const [legenda, setLegenda] = useState(job.legenda ?? "");
  const REDES = [["geral", "Geral"], ["instagram", "Instagram"], ["tiktok", "TikTok"], ["youtube", "YouTube"], ["facebook", "Facebook"]] as const;
  const [legRede, setLegRede] = useState<Record<string, string>>(() => ({ ...(((job.plano ?? {}) as { legendas?: Record<string, string> }).legendas ?? {}), ...(job.legendas ?? {}) }));
  const [abaLeg, setAbaLeg] = useState<string>("geral");
  const temPorRede = Object.values(legRede).some((t) => t?.trim());
  const [titulo, setTitulo] = useState(job.titulo);
  const [quando, setQuando] = useState(paraInput(job.agendado_para));
  const [ajuste, setAjuste] = useState("");
  const [pedindo, setPedindo] = useState(false);
  const r = job.revisao;
  const [aberto, setAberto] = useState(destacado);
  useEffect(() => { if (destacado) setAberto(true); }, [destacado]);
  const semRede = !!contasVz && !escolhidas.length;
  const aprovar = () => {
    // a IA às vezes deixa um recado para a equipe dentro da legenda: não deixa passar sem avisar
    if (/\[\s*nota interna/i.test([legenda, ...Object.values(legRede)].join("\n")) && !window.confirm("A legenda tem uma \"Nota interna\" escrita pela IA, que seria publicada junto. Abra os Detalhes e apague antes.\n\nAprovar mesmo assim?")) { setAberto(true); return; }
    return acao("aprovar", { id: job.id, legenda, titulo, agendado_para: new Date(quando).toISOString(), ...(contasVz ? { contas: escolhidas } : {}), ...(temPorRede ? { legendas: legRede } : {}) }, "Aprovado e agendado.");
  };

  // Cartão compacto: vídeo, título, notas e as ações principais. "Detalhes" abre o cartão inteiro.
  if (!aberto) {
    const nG = r?.gancho?.nota;
    return (
      <div id={`job-${job.id}`} className="flex flex-col gap-2 rounded-xl border p-2.5">
        {job.saida_url ? (
          <video src={job.saida_url} poster={job.capa_url ?? undefined} controls preload="none" className="aspect-[9/16] w-full rounded-lg bg-black" />
        ) : <div className="aspect-[9/16] rounded-lg bg-muted" />}
        <p className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-5" title={titulo}>{titulo}</p>
        {job.opcoes?.rotulo && <p className="truncate rounded-md bg-violet-500/10 px-2 py-0.5 text-[11px] text-violet-500" title={job.opcoes.rotulo}>Variação · {job.opcoes.rotulo}</p>}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {r?.nota != null && (
            <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 ${r.nota >= 7 ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}><Bot className="h-3 w-3" /> Nota {r.nota}</span>
          )}
          {nG != null && <span className={`rounded-full border px-2 py-0.5 ${Number(nG) >= 7 ? "text-emerald-500" : Number(nG) >= 5 ? "text-amber-500" : "text-rose-500"}`}>Gancho {nG}</span>}
          {(r?.atencao || !!r?.problemas?.length) && (
            <button type="button" onClick={() => setAberto(true)} className="flex items-center gap-1 text-amber-600 hover:underline" title="Ver o que a IA apontou">
              <AlertTriangle className="h-3 w-3" /> {r?.problemas?.length ? `${r.problemas.length} ponto(s)` : "revisar"}
            </button>
          )}
        </div>
        <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1 text-xs" title="Postar em" />
        <div className="flex gap-1.5">
          <Button size="sm" className="h-8 flex-1 px-2 text-xs" disabled={!!ocupado || semRede} onClick={aprovar} title="Aprovar e agendar com a legenda e as redes atuais">
            {ocupado === "aprovar" + job.id ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <CalendarClock className="mr-1 h-3.5 w-3.5" />} Aprovar
          </Button>
          <Button size="sm" variant="outline" className="h-8 px-2 text-xs" onClick={() => setAberto(true)} title="Ver legenda, redes, capa e revisão da IA">
            <ChevronDown className="mr-1 h-3.5 w-3.5" /> Detalhes
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div id={`job-${job.id}`} className={`col-span-full grid gap-4 rounded-xl border p-4 md:grid-cols-[220px_1fr] ${destacado ? "ring-2 ring-violet-500" : ""}`}>
      <div className="space-y-3">
        {job.saida_url ? (
          <video src={job.saida_url} poster={job.capa_url ?? undefined} controls className="aspect-[9/16] w-full rounded-lg bg-black" />
        ) : <div className="aspect-[9/16] rounded-lg bg-muted" />}
        <CapaControles conta={conta} jobId={job.id} capaUrl={job.capa_url} videoUrl={pl.limpo_url || job.saida_url} fundoLimpo={!!pl.limpo_url} modelo={modeloCapa} aoSalvarModelo={aoSalvarModelo} limpar={job.opcoes?.limpar ?? null} editorAtualizado={editorAtualizado} logoUrl={logoUrl}
          tituloCapa={pl.titulo_capa || job.titulo} layoutSalvo={pl.capa_layout ?? null} onMudou={recarregar} />
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm font-semibold" />
          {r?.nota != null && (
            <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${r.nota >= 7 ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}>
              <Bot className="h-3 w-3" /> Nota IA {r.nota}
            </span>
          )}
          {job.opcoes?.rotulo && <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-xs text-violet-500">Variação · {job.opcoes.rotulo}</span>}
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setAberto(false)}><ChevronUp className="mr-1 h-3.5 w-3.5" /> Recolher</Button>
        </div>
        {r?.atencao && <div className="flex items-center gap-1.5 text-xs text-amber-600"><AlertTriangle className="h-3.5 w-3.5" /> A IA tentou 2 vezes e ainda achou problemas: revise com atenção.</div>}
        {r?.resumo && <p className="text-xs text-muted-foreground">{r.resumo}</p>}
        {!!r?.problemas?.length && <ul className="list-disc pl-5 text-xs text-muted-foreground">{r.problemas.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        {r?.gancho?.nota != null && (
          <div className="rounded-md border p-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-medium">
              <span className={Number(r.gancho.nota) >= 7 ? "text-emerald-500" : Number(r.gancho.nota) >= 5 ? "text-amber-500" : "text-rose-500"}>Gancho (3 primeiros segundos): {r.gancho.nota}/10</span>
              {r.final?.nota != null && <span className="text-muted-foreground">· Final: {r.final.nota}/10</span>}
            </div>
            {r.gancho.motivo && <p className="mt-1 text-muted-foreground">{r.gancho.motivo}</p>}
            {r.gancho.sugestao && Number(r.gancho.nota) < 8 && <p className="mt-1 text-muted-foreground">Abertura mais forte: “{r.gancho.sugestao}”</p>}
            {r.final?.motivo && <p className="mt-1 text-muted-foreground">Final: {r.final.motivo}</p>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium">Legenda do post</label>
          {temPorRede && REDES.map(([k, t]) => (
            <button key={k} type="button" onClick={() => setAbaLeg(k)} className={`h-6 rounded-md border px-2 text-[11px] ${abaLeg === k ? "border-foreground/40 bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{t}</button>
          ))}
        </div>
        {abaLeg === "geral"
          ? <textarea value={legenda} onChange={(e) => setLegenda(e.target.value)} rows={5} className="w-full rounded-md border bg-background p-2 text-sm" />
          : <textarea value={legRede[abaLeg] ?? ""} onChange={(e) => setLegRede({ ...legRede, [abaLeg]: e.target.value })} rows={5} placeholder="Vazio = usa a legenda geral nessa rede" className="w-full rounded-md border bg-background p-2 text-sm" />}
        {temPorRede && <p className="text-[11px] text-muted-foreground">{abaLeg === "geral" ? "A geral vale para a Vizard e para qualquer rede sem legenda própria." : "Legenda própria dessa rede. Vale quando a publicação é pelo Upload-Post."}</p>}
        <div>
          <label className="block text-xs font-medium">Onde postar</label>
          {contasVz ? (
            ativas.length ? (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {ativas.map((c) => {
                  const on = escolhidas.includes(c.id);
                  return (
                    <button key={c.id} type="button" onClick={() => alternar(c.id)}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs transition-colors ${on ? "border-[#39ff14]/50 bg-[#39ff14]/10 text-[#39ff14]" : "border-border text-muted-foreground hover:text-foreground"}`}>
                      {on && <Check className="h-3 w-3" />}{c.platform} · {c.page || c.username || c.id}
                    </button>
                  );
                })}
              </div>
            ) : <p className="mt-1 text-xs text-rose-600">Nenhuma conta de rede ativa.</p>
          ) : <p className="mt-1 text-xs text-muted-foreground">Carregando contas das redes…</p>}
          {contasVz && !escolhidas.length && <p className="mt-1 text-xs text-amber-600">Escolha pelo menos uma rede.</p>}
          {escolhidas.some((id) => id.endsWith("#teste")) && (
            <p className="mt-1 text-xs text-muted-foreground">
              Reel de teste: o Instagram mostra primeiro a quem não segue a conta (exige conta pública com 1.000+ seguidores).{" "}
              {escolhidas.some((id) => id.endsWith("#teste") && escolhidas.includes(id.replace("#teste", "")))
                ? "Com o Reel normal marcado junto, saem dois posts: o normal para todos e o de teste só para não seguidores."
                : "Sem o Reel normal, o Instagram libera para os seguidores sozinho se ele for bem em 72 horas."}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium">Postar em</label>
            <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm" />
          </div>
          <Button size="sm" disabled={!!ocupado || semRede} onClick={aprovar}>
            {ocupado === "aprovar" + job.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CalendarClock className="mr-1 h-4 w-4" />} Aprovar e agendar
          </Button>
          <Button size="sm" variant="outline" disabled={!!ocupado} onClick={() => setPedindo((v) => !v)}><Wand2 className="mr-1 h-4 w-4" /> Pedir ajuste</Button>
          <Button size="sm" variant="ghost" disabled={!!ocupado} onClick={() => confirm("Descartar este vídeo?") && acao("descartar", { id: job.id }, "Descartado.")}><Trash2 className="mr-1 h-4 w-4" /> Descartar</Button>
        </div>
        {pedindo && (
          <div className="flex gap-2">
            <input value={ajuste} onChange={(e) => setAjuste(e.target.value)} placeholder="Ex.: começar no trecho da holding, tirar a imagem do meio…" className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm" />
            <Button size="sm" disabled={!ajuste.trim() || !!ocupado} onClick={() => acao("ajuste", { id: job.id, texto: ajuste }, "Pedido enviado: o PC vai refazer.")}>Enviar</Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Configuracao(p: {
  cfg: Config; st: Status; token: string | null; contasVz: ContaVizard[] | null; ocupado: string | null;
  nome: string; onPastas: () => void; onToken: () => void; onContasVz: () => void; onSalvar: (d: Record<string, unknown>) => void;
}) {
  const [estilo, setEstilo] = useState<Estilo>(p.cfg.estilo);
  const [escolhidas, setEscolhidas] = useState<string[]>(p.cfg.contas_vizard);
  const [intervalo, setIntervalo] = useState(p.cfg.intervalo_dias);
  const set = <K extends keyof Estilo>(k: K, v: Estilo[K]) => setEstilo((e) => ({ ...e, [k]: v }));
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Primeiros passos · Configuração de {p.nome}</CardTitle><p className="text-xs text-muted-foreground">Faça os passos 1, 2 e 3 abaixo. Este quadro some sozinho quando tudo estiver pronto (o botão Configurar abre de novo).</p></CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">1. Google Drive</h3>
          {p.st.saEmail ? (
            <p className="text-xs text-muted-foreground">Compartilhe a pasta raiz como <b>Editor</b> com: <code className="select-all rounded bg-muted px-1">{p.st.saEmail}</code></p>
          ) : <p className="text-xs text-rose-600">{p.st.saErro ?? "Falta a service account (GOOGLE_SA_JSON) na Vercel."}</p>}
          <Button size="sm" variant="outline" disabled={!p.st.drive || !!p.ocupado} onClick={p.onPastas}><FolderOpen className="mr-1.5 h-4 w-4" /> {p.cfg.pastas.cortes ? "Conferir pastas" : "Criar pastas no Drive"}</Button>
          {p.cfg.pastas.cortes && <p className="text-xs text-emerald-600">Pastas prontas: {p.nome}/Cortes, {p.nome}/Notícias, {p.nome}/Viral, {p.nome}/_Processados</p>}
        </section>

        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">2. Editor no seu PC</h3>
          <a href="/downloads/farol-worker.zip" download><Button size="sm" variant="outline"><Download className="mr-1.5 h-4 w-4" /> Baixar programa do PC</Button></a>
          <Button size="sm" variant="outline" className="ml-2" disabled={!!p.ocupado} onClick={() => confirm("Gerar um token novo desconecta o PC atual. Continuar?") && p.onToken()}><KeyRound className="mr-1.5 h-4 w-4" /> Conectar PC (gerar token)</Button>
          {p.token && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
              Copie agora (aparece só uma vez) e cole no instalador: <code className="select-all break-all font-mono">{p.token}</code>
            </div>
          )}
          <p className="text-xs text-muted-foreground">Licença do Remotion: grátis para a CP (até 3 pessoas). Para empresas maiores, use a licença “Automators”.</p>
        </section>

        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">3. Onde postar</h3>
          <Button size="sm" variant="outline" disabled={!p.st.vizard || !!p.ocupado} onClick={p.onContasVz}><RefreshCw className="mr-1.5 h-4 w-4" /> Carregar contas das redes</Button>
          {!p.st.vizard && <p className="text-xs text-rose-600">Falta VIZARD_API_KEY ou UPLOAD_POST_API_KEY na Vercel.</p>}
          {p.contasVz && (
            <div className="space-y-1">
              {p.contasVz.filter((c) => !c.status || !/not|disconn|expir|inativ/i.test(c.status)).map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={escolhidas.includes(c.id)} onChange={(e) => setEscolhidas((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))} />
                  {c.platform} · {c.page || c.username || c.id}
                </label>
              ))}
            </div>
          )}
          {!p.contasVz && !!escolhidas.length && <p className="text-xs text-muted-foreground">{escolhidas.length} conta(s) escolhida(s).</p>}
          <div className="flex items-center gap-2 text-xs">
            Cortes de um mesmo vídeo: 1 a cada
            <input type="number" min={0} max={30} value={intervalo} onChange={(e) => setIntervalo(+e.target.value)} className="w-14 rounded border bg-background px-1 py-0.5" /> dia(s)
          </div>
        </section>

        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">4. Estilo dos vídeos</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex items-center gap-2">Cor de destaque <input type="color" value={estilo.cor} onChange={(e) => set("cor", e.target.value)} /></label>
            <label className="flex items-center gap-2">Cor do texto <input type="color" value={estilo.corTexto} onChange={(e) => set("corTexto", e.target.value)} /></label>
            <label className="flex items-center gap-2">Fundo <input type="color" value={estilo.fundo} onChange={(e) => set("fundo", e.target.value)} /></label>
            <label className="flex items-center gap-2">Legenda
              <select value={estilo.legendaPos} onChange={(e) => set("legendaPos", e.target.value as Estilo["legendaPos"])} className="rounded border bg-background px-1">
                <option value="baixo">embaixo</option><option value="meio">no meio</option>
              </select>
            </label>
            <label className="flex items-center gap-2">React
              <select value={estilo.reactLayout} onChange={(e) => set("reactLayout", e.target.value as Estilo["reactLayout"])} className="rounded border bg-background px-1">
                <option value="empilhado">viral em cima, pessoa embaixo</option><option value="pip">pessoa no cantinho</option>
              </select>
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={estilo.zoom} onChange={(e) => set("zoom", e.target.checked)} /> Zoom nos destaques</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={estilo.barraProgresso} onChange={(e) => set("barraProgresso", e.target.checked)} /> Barra de progresso</label>
          </div>
          <input value={estilo.cta} onChange={(e) => set("cta", e.target.value)} placeholder="Texto do CTA final" className="w-full rounded-md border bg-background px-2 py-1 text-xs" />
          <input value={estilo.logoUrl ?? ""} onChange={(e) => set("logoUrl", e.target.value || null)} placeholder="Link do logo (PNG transparente), opcional" className="w-full rounded-md border bg-background px-2 py-1 text-xs" />
        </section>

        <div className="lg:col-span-2">
          <Button size="sm" disabled={!!p.ocupado} onClick={() => p.onSalvar({ estilo, contas_vizard: escolhidas, intervalo_dias: intervalo })}>Salvar configuração</Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------- canvas de nós no padrão visual do construtor de funis do ZapData ----------
   Blocos com cabeçalho tingido pela cor do tipo, ícone em quadrado colorido, portas redondas
   e linhas curvas ligando saída → entrada. Linhas laranja saem das opções de um bloco. */

type TipoBloco = "gatilho" | "estilo" | "acao" | "espera" | "aprovar" | "video" | "publicar";
const COR_BLOCO: Record<TipoBloco, { cor: string; fundo: string }> = {
  gatilho: { cor: "#F97316", fundo: "rgba(154,52,18,0.35)" },   // laranja escuro
  estilo: { cor: "#C026D3", fundo: "rgba(134,25,143,0.30)" },   // roxo (botões)
  acao: { cor: "#F59E0B", fundo: "rgba(146,64,14,0.35)" },      // laranja
  espera: { cor: "#14B8A6", fundo: "rgba(17,94,89,0.35)" },     // verde-azulado
  aprovar: { cor: "#3B82F6", fundo: "rgba(30,58,138,0.35)" },   // azul (texto)
  video: { cor: "#EC4899", fundo: "rgba(131,24,67,0.35)" },     // rosa
  publicar: { cor: "#A1A1AA", fundo: "rgba(63,63,70,0.45)" },   // cinza (pixel)
};

const W = 232; // largura do bloco

function Bloco(p: {
  x: number; y: number; n: number; tipo: TipoBloco; titulo: string; icon: React.ComponentType<{ className?: string }>;
  tag?: string; children?: React.ReactNode; opcoes?: string[]; abrir?: () => void; href?: string | null; destaque?: boolean;
}) {
  const c = COR_BLOCO[p.tipo];
  const corpo = (
    <div className={`absolute rounded-xl border bg-[#1c1c1f] text-left shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${p.destaque ? "border-[#F97316]" : "border-white/10"}`} style={{ left: p.x, top: p.y, width: W }}>
      {/* número do bloco */}
      <span className="absolute -left-2.5 -top-2.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-[#39FF14] text-[11px] font-bold text-black">{p.n}</span>
      <div className="flex items-center gap-2 rounded-t-xl px-3 py-2" style={{ background: c.fundo }}>
        <span className="flex h-6 w-6 items-center justify-center rounded-md text-white" style={{ background: c.cor }}><p.icon className="h-3.5 w-3.5" /></span>
        <span className="flex-1 truncate text-[13px] font-semibold text-white">{p.titulo}</span>
        {p.tag && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{p.tag}</span>}
      </div>
      {p.children && <div className="px-3 py-2 text-[12px] leading-snug text-white/70">{p.children}</div>}
      {p.opcoes && (
        <div className="border-t border-white/10">
          {p.opcoes.map((o) => (
            <div key={o} className="relative border-b border-white/5 px-3 py-1 text-[11px] font-medium text-white/85 last:border-0">
              {o}
              <span className="absolute -right-[7px] top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-[#F97316] bg-[#1c1c1f]" />
            </div>
          ))}
        </div>
      )}
      {/* portas */}
      <span className="absolute -left-[7px] top-[18px] h-3 w-3 rounded-full border-2 border-white/40 bg-[#1c1c1f]" />
      {!p.opcoes && <span className="absolute -right-[7px] top-[18px] h-3 w-3 rounded-full border-2 border-white/40 bg-[#1c1c1f]" />}
    </div>
  );
  if (p.href) return <a href={p.href} target="_blank" rel="noreferrer" title="Abrir no Drive">{corpo}</a>;
  if (p.abrir) return <button type="button" onClick={p.abrir} className="contents">{corpo}</button>;
  return corpo;
}

/** Linha curva entre dois pontos (saída → entrada). */
function Curva({ a, b, laranja }: { a: [number, number]; b: [number, number]; laranja?: boolean }) {
  const dx = Math.max(60, Math.abs(b[0] - a[0]) / 2);
  return (
    <path d={`M${a[0]},${a[1]} C${a[0] + dx},${a[1]} ${b[0] - dx},${b[1]} ${b[0]},${b[1]}`}
      fill="none" stroke={laranja ? "#F97316" : "rgba(255,255,255,0.35)"} strokeWidth={laranja ? 2 : 1.5} />
  );
}

export function FluxoCanvas(p: {
  fluxo: (typeof FLUXOS)[number]; cont: Record<string, number>; estilo: Estilo | null; contasVz: number; onAbrirEstilo: () => void; pastaUrl: string | null;
}) {
  const n = (k: string) => (p.cont[k] ? `${p.cont[k]} vídeo(s) agora` : "nenhum vídeo agora");
  const acao = p.fluxo.id === "react"
    ? { t: "Reagir a virais", d: "Viral em cima, reação embaixo. Depois da reação, a pessoa ocupa a tela toda." }
    : p.fluxo.id === "noticias"
      ? { t: "Notícia com imagens", d: "Fala da pessoa + imagens de apoio escolhidas pela IA nos momentos-chave." }
      : { t: "Cortes para Reels", d: "A IA escolhe de 1 a 6 trechos de 30 a 90 s com gancho e final fechado." };
  const opcoesEstilo = [
    "Legenda animada palavra a palavra",
    p.estilo?.zoom ? "Zoom nos destaques" : "Sem zoom",
    `CTA: ${p.estilo?.cta ?? "—"}`.slice(0, 34),
  ];
  // posições (canvas de 1120 × 560)
  const B = {
    g: { x: 30, y: 70 }, e: { x: 330, y: 20 }, a: { x: 640, y: 40 },
    r: { x: 330, y: 250 }, ap: { x: 640, y: 250 }, v: { x: 330, y: 400 }, pub: { x: 860, y: 400 },
  };
  const saida = (b: { x: number; y: number }, dy = 24): [number, number] => [b.x + W + 6, b.y + dy];
  const entrada = (b: { x: number; y: number }, dy = 24): [number, number] => [b.x - 6, b.y + dy];

  return (
    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121214]">
      <div className="relative h-[560px] w-[1120px] bg-[radial-gradient(circle,rgba(255,255,255,0.10)_1px,transparent_1px)] [background-size:18px_18px]">
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
          <Curva a={saida(B.g)} b={entrada(B.e)} />
          {[0, 1, 2].map((i) => <Curva key={i} laranja a={[B.e.x + W + 6, B.e.y + 92 + i * 24]} b={entrada(B.a)} />)}
          <Curva a={saida(B.a)} b={entrada(B.r)} />
          <Curva a={saida(B.r)} b={entrada(B.ap)} />
          <Curva a={saida(B.ap)} b={entrada(B.v)} />
          <Curva a={saida(B.v)} b={entrada(B.pub)} />
        </svg>

        <Bloco n={1} tipo="gatilho" titulo="Iniciar" icon={FolderOpen} x={B.g.x} y={B.g.y} href={p.pastaUrl}>
          <div className="mb-2 text-white/50">Quando…</div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2">
            <div className="text-[12px] font-semibold text-white">Um vídeo chega no Drive</div>
            <div className="text-[11px] text-white/60">Pasta: CP/{p.fluxo.pasta}{p.fluxo.id === "react" ? " (viral + react)" : ""}</div>
          </div>
          <div className="mt-2 rounded-lg border border-dashed border-white/15 py-1.5 text-center text-[11px] text-white/50">Nome com data e hora: “Vídeo Tema 18.12 18h”</div>
          <div className="mt-2 text-right text-[11px] text-white/40">{n("fonte")}</div>
        </Bloco>

        <Bloco n={2} tipo="estilo" titulo="Estilo de vídeo" icon={Palette} x={B.e.x} y={B.e.y} opcoes={opcoesEstilo} abrir={p.onAbrirEstilo}>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.estilo?.cor ?? "#3DFF2E" }} /> {opcoesEstilo.length} opções aplicadas
          </span>
        </Bloco>

        <Bloco n={3} tipo="acao" titulo={acao.t} tag="PC" icon={p.fluxo.icon} x={B.a.x} y={B.a.y}>
          {acao.d}
          <div className="mt-1.5 text-[11px] text-white/40">{n("editar")}</div>
        </Bloco>

        <Bloco n={4} tipo="espera" titulo="Revisão da IA" icon={Bot} x={B.r.x} y={B.r.y}>
          Nota mínima 7. Abaixo disso refaz sozinho (até 2 vezes).
        </Bloco>

        <Bloco n={5} tipo="aprovar" titulo="Aprovação" icon={ThumbsUp} x={B.ap.x} y={B.ap.y} destaque={!!p.cont.aprovar}
          abrir={() => document.getElementById("aprovacao")?.scrollIntoView({ behavior: "smooth" })}>
          Aviso no WhatsApp. Você aprova, pede ajuste ou descarta.
          <div className="mt-1.5 text-[11px] text-white/40">{n("aprovar")}</div>
        </Bloco>

        <Bloco n={6} tipo="video" titulo="Vídeo final" icon={Clapperboard} x={B.v.x} y={B.v.y}>
          <div className="flex h-20 items-center justify-center rounded-lg bg-[#4a1d33]">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-[#EC4899]">▶</span>
          </div>
        </Bloco>

        <Bloco n={7} tipo="publicar" titulo="Publicar · Vizard" icon={Send} x={B.pub.x} y={B.pub.y} abrir={p.onAbrirEstilo}>
          {p.contasVz ? `${p.contasVz} conta(s) no horário aprovado` : "Escolha as contas das redes"}
          <div className="mt-1.5 text-[11px] text-white/40">{n("publicar")}</div>
        </Bloco>
      </div>
    </div>
  );
}
