"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow, ReactFlowProvider, Background, Controls, MiniMap, Handle, Position, addEdge, applyEdgeChanges, applyNodeChanges,
  type Node, type Edge, type NodeChange, type EdgeChange, type Connection, type NodeProps, useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Plus, Trash2, Save, RotateCcw, X, Power, FolderOpen, Palette, Scissors, Newspaper, Flame, Combine, Minimize2, BadgeCheck, CalendarClock, type LucideIcon } from "lucide-react";
import { BLOCOS, ESTILO_BASE, FONTES, modelo, resolver, type Bloco, type Ligacao, type TipoBloco, type TipoFluxo, type EstiloCfg } from "@/lib/esteira/blocos";

type Fluxo = { id: string; tipo: TipoFluxo; nome: string; nodes: Bloco[]; edges: Ligacao[]; ativo: boolean; atualizado_por: string | null; updated_at: string };
type ContaVz = { id: string; platform: string; username: string };
type Dados = { tipo: TipoBloco; config: Record<string, unknown>; numero: number };
type N = Node<Dados, "bloco">;

const ABAS: { id: TipoFluxo; nome: string }[] = [
  { id: "cortes", nome: "Cortes" }, { id: "noticias", nome: "Notícias" }, { id: "react", nome: "React" }, { id: "combinar", nome: "Combinar trechos" },
];

const paraNodes = (b: Bloco[]): N[] => b.map((x, i) => ({ id: x.id, type: "bloco", position: { x: x.x, y: x.y }, data: { tipo: x.tipo, config: x.config, numero: i + 1 } }));
const paraEdges = (l: Ligacao[]): Edge[] => l.map((e) => ({ ...e, type: "default", style: { stroke: "#F97316", strokeWidth: 2 } }));
const deNodes = (n: N[]): Bloco[] => n.map((x) => ({ id: x.id, tipo: x.data.tipo, x: Math.round(x.position.x), y: Math.round(x.position.y), config: x.data.config }));
const deEdges = (e: Edge[]): Ligacao[] => e.map((x) => ({ id: x.id, source: x.source, sourceHandle: x.sourceHandle ?? "", target: x.target, targetHandle: x.targetHandle ?? "" }));

/* ---------- Bloco no visual do construtor de funis ---------- */
function resumo(tipo: TipoBloco, c: Record<string, unknown>, contas: ContaVz[]): string[] {
  switch (tipo) {
    case "drive": return ["Quando um vídeo novo chega na pasta"];
    case "estilo": {
      const dest: Record<string, string> = { nenhum: "sem destaque", cor: "destaque por cor", caixa: "destaque em caixa", maior: "destaque maior", sublinhado: "destaque sublinhado" };
      return [String(c.nome ?? "Estilo"), `${c.fonte} ${c.peso} · ${c.maiusculas ? "MAIÚSCULAS" : "normal"}`, c.legendas ? `Legendas · ${dest[String(c.destaqueTipo ?? "cor")]}` : "Legendas desligadas", c.ctaAtivo === false ? "Sem CTA" : "Com CTA"];
    }
    case "cortes": return [c.resultado === "inteiro" ? "Vídeo inteiro" : `${c.quantidade} cortes de até ${c.duracaoMax}s`, c.removerPausas ? "Remove pausas" : "Mantém pausas", `Enquadramento: ${c.enquadramento}`];
    case "noticia": return [c.imagens ? `Até ${c.maxImagens} imagens de apoio` : "Sem imagens", `Enquadramento: ${c.enquadramento}`];
    case "react": return [c.layout === "pip" ? "Reação em janelinha" : "Viral em cima, reação embaixo", `Volume do viral ${c.volumeViral}%`];
    case "combinar": return [`${c.quantidade} combinações`, "Início + Meio + Fim"];
    case "comprimir": return [`Qualidade ${c.qualidade}`];
    case "aprovacao": return [c.modo === "automatica" ? `Automática se nota ≥ ${c.notaMin}` : "Manual", c.avisarWhats ? "Avisa no WhatsApp" : "Sem aviso"];
    case "publicar": {
      const ids = (c.contas as string[]) ?? [];
      const nomes = ids.map((id) => contas.find((x) => x.id === id)).filter(Boolean).map((x) => `${x!.platform} ${x!.username}`);
      return [nomes.length ? nomes.slice(0, 3).join(", ") + (nomes.length > 3 ? "…" : "") : ids.length ? `${ids.length} conta(s)` : "Contas da configuração geral", c.quando === "imediato" ? "Publica na hora" : "No horário do nome do arquivo"];
    }
  }
}

const ICONES: Record<TipoBloco, LucideIcon> = {
  drive: FolderOpen, estilo: Palette, cortes: Scissors, noticia: Newspaper, react: Flame,
  combinar: Combine, comprimir: Minimize2, aprovacao: BadgeCheck, publicar: CalendarClock,
};

function BlocoNode({ data, selected }: NodeProps<N>) {
  const d = BLOCOS[data.tipo];
  const contas = (globalThis as { __contasVz?: ContaVz[] }).__contasVz ?? [];
  const linhas = resumo(data.tipo, data.config, contas);
  const alto = Math.max(d.entradas.length, d.saidas.length);
  return (
    <div className={`w-[230px] overflow-visible rounded-lg border bg-[#141416] text-[12px] shadow-lg transition ${selected ? "border-[#39ff14] ring-1 ring-[#39ff14]/40" : "border-[#2a2a30]"}`}>
      <div className="relative flex items-center gap-2 rounded-t-lg px-3 py-2" style={{ background: d.fundo, borderBottom: `1px solid ${d.cor}55` }}>
        {(() => { const Icone = ICONES[data.tipo]; return <span title={`Bloco ${data.numero}`} className="flex h-5 w-5 shrink-0 items-center justify-center"><Icone className="h-4 w-4 text-white" /></span>; })()}
        <span className="font-semibold text-white">{d.nome}</span>
      </div>
      <div className="space-y-0.5 px-3 py-2 text-[#9a9aa3]">{linhas.map((l, i) => <div key={i} className="truncate">{l}</div>)}</div>
      {alto > 0 && (
        <div className="border-t border-[#2a2a30]">
          {Array.from({ length: alto }).map((_, i) => {
            const e = d.entradas[i]; const s = d.saidas[i];
            return (
              <div key={i} className="relative flex h-7 items-center justify-between px-3 text-[11px]">
                <span className="text-[#c9c9cf]">{e?.nome ?? ""}</span>
                <span className="text-[#c9c9cf]">{s?.nome ?? ""}</span>
                {e && <Handle type="target" position={Position.Left} id={e.id} style={{ background: e.cor, width: 10, height: 10, border: "2px solid #141416", top: "50%" }} />}
                {s && <Handle type="source" position={Position.Right} id={s.id} style={{ background: s.cor, width: 10, height: 10, border: "2px solid #141416", top: "50%" }} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
const nodeTypes = { bloco: BlocoNode };

/* ---------- Campos do painel ---------- */
const lbl = "mb-1 block text-[11px] font-medium text-[#9a9aa3]";
const inp = "h-8 w-full rounded-md border border-[#2a2a30] bg-[#0b0b0d] px-2 text-[12px] text-white outline-none focus:border-[#39ff14]";
function Campo({ t, children }: { t: string; children: React.ReactNode }) { return <label className="block"><span className={lbl}>{t}</span>{children}</label>; }
function Num({ t, v, on, min, max, step = 1 }: { t: string; v: unknown; on: (n: number) => void; min: number; max: number; step?: number }) {
  return <Campo t={`${t}: ${v}`}><input type="range" min={min} max={max} step={step} value={Number(v)} onChange={(e) => on(Number(e.target.value))} className="w-full accent-[#39ff14]" /></Campo>;
}
function Secao({ t }: { t: string }) { return <div className="border-t border-[#2a2a30] pt-3 text-[11px] font-semibold uppercase tracking-wide text-[#9a9aa3]">{t}</div>; }
function Opcoes({ t, v, on, ops }: { t: string; v: unknown; on: (s: string) => void; ops: [string, string][] }) {
  return <Campo t={t}><div className="flex flex-wrap gap-1">{ops.map(([a, b]) => <button key={a} type="button" onClick={() => on(a)} className={`h-7 rounded-md border px-2 text-[11px] ${String(v) === a ? "border-[#39ff14]/50 bg-[#39ff14]/10 text-[#39ff14]" : "border-[#2a2a30] text-white hover:border-[#55555c]"}`}>{b}</button>)}</div></Campo>;
}
function Sel({ t, v, on, ops }: { t: string; v: unknown; on: (s: string) => void; ops: [string, string][] }) {
  return <Campo t={t}><select className={inp} value={String(v)} onChange={(e) => on(e.target.value)}>{ops.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></Campo>;
}
function Chk({ t, v, on }: { t: string; v: unknown; on: (b: boolean) => void }) {
  return <label className="flex items-center gap-2 text-[12px] text-white"><input type="checkbox" checked={!!v} onChange={(e) => on(e.target.checked)} className="accent-[#39ff14]" />{t}</label>;
}
function Cor({ t, v, on }: { t: string; v: unknown; on: (s: string) => void }) {
  return <Campo t={t}><div className="flex gap-2"><input type="color" value={String(v)} onChange={(e) => on(e.target.value)} className="h-8 w-10 rounded border border-[#2a2a30] bg-transparent" /><input className={inp} value={String(v)} onChange={(e) => on(e.target.value)} /></div></Campo>;
}
function Enquadramento({ c, set }: { c: Record<string, unknown>; set: (k: string, v: unknown) => void }) {
  return (<>
    <Sel t="Enquadramento" v={c.enquadramento} on={(v) => set("enquadramento", v)} ops={[["preencher", "Preencher a tela (corta as bordas)"], ["caber", "Caber inteiro (fundo desfocado)"]]} />
    {c.enquadramento === "preencher" && <><Num t="Posição horizontal %" v={c.posX} min={0} max={100} on={(v) => set("posX", v)} /><Num t="Posição vertical %" v={c.posY} min={0} max={100} on={(v) => set("posY", v)} /></>}
  </>);
}

function PreviaEstilo({ c }: { c: EstiloCfg }) {
  const txt = c.maiusculas ? "ESSA É A LEGENDA DO SEU VÍDEO" : "Essa é a legenda do seu vídeo";
  const pal = txt.split(" ");
  const fundo = c.opacidadeFundo > 0 ? `${c.fundoTexto}${Math.round((c.opacidadeFundo / 100) * 255).toString(16).padStart(2, "0")}` : "transparent";
  return (
    <div className="relative mx-auto aspect-[9/16] w-[170px] overflow-hidden rounded-lg border border-[#2a2a30] bg-gradient-to-b from-[#2a3550] to-[#141416]">
      {c.headline && (
        <div className="absolute inset-x-2 text-center" style={{ top: `${c.tituloPosY}%` }}>
          <span style={{ fontFamily: c.tituloFonte, fontWeight: c.tituloPeso, fontSize: 3 + c.tituloTamanho / 8, lineHeight: 1.15, color: c.tituloCorTexto,
            background: c.tituloFundo ? c.tituloCorFundo : undefined, padding: c.tituloFundo ? "1px 4px" : 0, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone",
            WebkitTextStroke: !c.tituloFundo && c.tituloContorno ? `${c.tituloContorno / 5}px #000` : undefined, paintOrder: "stroke" }}>
            {c.tituloMaiusculas ? "TÍTULO DO VÍDEO" : "Título do vídeo"}
          </span>
        </div>
      )}
      {c.legendas && (
        <div className="absolute -translate-x-1/2 -translate-y-1/2 text-center leading-tight" style={{ top: `${c.posY}%`, left: `${c.posX}%`, width: "88%", fontFamily: c.fonte, fontWeight: c.peso, fontStyle: c.italico ? "italic" : "normal", fontSize: 6 + c.tamanho / 8, color: c.cor, WebkitTextStroke: c.contorno ? `${c.contorno / 4}px ${c.corContorno}` : undefined, background: fundo, padding: c.opacidadeFundo ? "2px 4px" : 0, borderRadius: 3 }}>
          {pal.map((p, i) => <span key={i} style={{ color: i === 3 ? c.destaque : undefined }}>{p} </span>)}
        </div>
      )}
      {c.barraProgresso && <div className="absolute bottom-0 left-0 h-1 w-2/5" style={{ background: c.destaque }} />}
    </div>
  );
}

function Painel(p: { n: N; ligacoes: Edge[]; nodes: N[]; contas: ContaVz[]; podeEditar: boolean; onCfg: (c: Record<string, unknown>) => void; onApagar: () => void; onFechar: () => void; onDesligar: (id: string) => void }) {
  const [aba, setAbaBruto] = useState<"config" | "visual" | "conexoes">("config");
  // guarda a rolagem de cada aba: voltar de "Visualização" não joga a "Configuração" para o início
  const rolagem = useRef<HTMLDivElement>(null);
  const posicoes = useRef<Record<string, number>>({});
  const setAba = (k: "config" | "visual" | "conexoes") => { posicoes.current[aba] = rolagem.current?.scrollTop ?? 0; setAbaBruto(k); };
  useLayoutEffect(() => { if (rolagem.current) rolagem.current.scrollTop = posicoes.current[aba] ?? 0; }, [aba]);
  const d = BLOCOS[p.n.data.tipo]; const c = p.n.data.config;
  const set = (k: string, v: unknown) => p.onCfg({ ...c, [k]: v });
  const setVarios = (o: Record<string, unknown>) => p.onCfg({ ...c, ...o });
  const ehEstilo = p.n.data.tipo === "estilo";
  const [modelos, setModelos] = useState<{ id: string; nome: string; config: Record<string, unknown> }[]>([]);
  const [nomeModelo, setNomeModelo] = useState("");
  const [msgModelo, setMsgModelo] = useState<string | null>(null);
  useEffect(() => {
    if (!ehEstilo) return;
    fetch("/api/esteira/modelos", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j.ok) setModelos(j.modelos); }).catch(() => {});
  }, [ehEstilo]);
  async function acaoModelo(body: Record<string, unknown>, ok: string) {
    setMsgModelo(null);
    try {
      const r = await fetch("/api/esteira/modelos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Falhou");
      setModelos(j.modelos); setMsgModelo(ok);
    } catch (err) { setMsgModelo(err instanceof Error ? err.message : "Falhou"); }
  }
  const nome = (id: string) => { const x = p.nodes.find((n) => n.id === id); return x ? `${x.data.numero}. ${BLOCOS[x.data.tipo].nome}` : id; };
  const minhas = p.ligacoes.filter((e) => e.source === p.n.id || e.target === p.n.id);
  let form: React.ReactNode = null;
  switch (p.n.data.tipo) {
    case "drive": form = <p className="text-[12px] text-[#9a9aa3]">Este bloco olha a pasta do fluxo no Drive a cada 3 minutos. Combinar trechos: nomeie os arquivos “Início …”, “Meio …”, “Fim …” com o mesmo título.</p>; break;
    case "estilo": {
      const e = { ...ESTILO_BASE, ...c } as Record<string, unknown>;
      const posLeg = Number(e.posY) <= 30 ? "topo" : Number(e.posY) <= 58 ? "meio" : "baixo";
      form = (<>
      <Campo t="Nome do estilo"><input className={inp} value={String(e.nome)} onChange={(ev) => set("nome", ev.target.value)} /></Campo>
      <Campo t="Modelos prontos"><div className="flex flex-wrap gap-1">
        <button type="button" className="h-7 rounded-md border border-[#2a2a30] px-2 text-[11px] text-white hover:border-[#39ff14]" onClick={() => setVarios({ destaqueTipo: "sublinhado", maiusculas: false, opacidadeOutras: 70, peso: 700, palavrasPorVez: 3, cor: "#FFFFFF", contorno: 0 })}>Sublinhado</button>
        <button type="button" className="h-7 rounded-md border border-[#2a2a30] px-2 text-[11px] text-white hover:border-[#39ff14]" onClick={() => setVarios({ destaqueTipo: "caixa", maiusculas: true, opacidadeOutras: 100, peso: 900, palavrasPorVez: 3, contorno: 0 })}>Caixa colorida</button>
        <button type="button" className="h-7 rounded-md border border-[#2a2a30] px-2 text-[11px] text-white hover:border-[#39ff14]" onClick={() => setVarios({ destaqueTipo: "cor", maiusculas: true, opacidadeOutras: 100, peso: 900, palavrasPorVez: 2, contorno: 3 })}>Clássico</button>
        <button type="button" className="h-7 rounded-md border border-[#2a2a30] px-2 text-[11px] text-white hover:border-[#39ff14]" onClick={() => setVarios({ destaqueTipo: "nenhum", animacao: "nenhuma", palavrasPorVez: 5, maiusculas: false, peso: 600 })}>Simples</button>
      </div></Campo>
      <Campo t="Meus modelos (todas as empresas)">
        {modelos.length ? <div className="flex flex-wrap gap-1">{modelos.map((m) => (
          <span key={m.id} className="inline-flex h-7 items-center overflow-hidden rounded-md border border-[#2a2a30] text-[11px] text-white">
            <button type="button" className="h-full px-2 hover:bg-[#1f1f24]" title="Aplicar este modelo" onClick={() => p.onCfg({ ...ESTILO_BASE, ...m.config })}>{m.nome}</button>
            {p.podeEditar && <button type="button" className="h-full border-l border-[#2a2a30] px-1.5 text-[#9a9aa3] hover:text-rose-400" title="Apagar modelo" onClick={() => { if (confirm(`Apagar o modelo "${m.nome}"?`)) acaoModelo({ acao: "apagar", id: m.id }, "Modelo apagado."); }}><X className="h-3 w-3" /></button>}
          </span>
        ))}</div> : <p className="text-[11px] text-[#9a9aa3]">Nenhum modelo salvo ainda.</p>}
      </Campo>
      {p.podeEditar && <div className="flex gap-1">
        <input className={inp} placeholder="Nome do novo modelo" value={nomeModelo} onChange={(ev) => setNomeModelo(ev.target.value)} />
        <button type="button" disabled={!nomeModelo.trim()} className="h-8 shrink-0 rounded-md bg-[#39ff14] px-2 text-[11px] font-semibold text-black disabled:opacity-40" onClick={() => { const n = nomeModelo.trim(); acaoModelo({ nome: n, config: e }, modelos.some((m) => m.nome === n) ? `Modelo "${n}" atualizado.` : `Modelo "${n}" salvo.`).then(() => setNomeModelo("")); }}>Salvar como modelo</button>
      </div>}
      {msgModelo && <p className="text-[11px] text-[#9a9aa3]">{msgModelo}</p>}

      <Secao t="Legenda" />
      <Chk t="Mostrar legendas" v={e.legendas} on={(v) => set("legendas", v)} />
      <Sel t="Fonte" v={e.fonte} on={(v) => set("fonte", v)} ops={FONTES.map((f) => [f, f])} />
      <Sel t="Peso" v={e.peso} on={(v) => set("peso", Number(v))} ops={[["400", "Normal"], ["600", "Semi-negrito"], ["700", "Negrito"], ["900", "Extra-negrito"]]} />
      <Num t="Palavras por vez" v={e.palavrasPorVez} min={1} max={6} on={(v) => set("palavrasPorVez", v)} />
      <Num t="Tamanho" v={e.tamanho} min={30} max={100} on={(v) => set("tamanho", v)} />
      <Opcoes t="Posição" v={posLeg} on={(v) => set("posY", v === "topo" ? 22 : v === "meio" ? 50 : 72)} ops={[["topo", "Topo"], ["meio", "Meio"], ["baixo", "Baixo"]]} />
      <Num t="Ajuste fino vertical %" v={e.posY} min={10} max={90} on={(v) => set("posY", v)} /><Num t="Posição horizontal %" v={e.posX} min={10} max={90} on={(v) => set("posX", v)} />
      <Cor t="Cor do texto" v={e.cor} on={(v) => set("cor", v)} />
      <Num t="Contorno" v={e.contorno} min={0} max={10} on={(v) => set("contorno", v)} /><Cor t="Cor do contorno" v={e.corContorno} on={(v) => set("corContorno", v)} />
      <Cor t="Fundo do texto" v={e.fundoTexto} on={(v) => set("fundoTexto", v)} /><Num t="Opacidade do fundo %" v={e.opacidadeFundo} min={0} max={100} on={(v) => set("opacidadeFundo", v)} />
      <Sel t="Animação" v={e.animacao} on={(v) => set("animacao", v)} ops={[["palavra", "Palavra por palavra"], ["pop", "Pop"], ["nenhuma", "Nenhuma"]]} />
      <div className="grid grid-cols-2 gap-2"><Chk t="MAIÚSCULAS" v={e.maiusculas} on={(v) => set("maiusculas", v)} /><Chk t="Itálico" v={e.italico} on={(v) => set("italico", v)} /><Chk t="Sombra" v={e.sombra} on={(v) => set("sombra", v)} /></div>

      <Secao t="Destaque da palavra falada" />
      <Opcoes t="Tipo" v={e.destaqueTipo} on={(v) => set("destaqueTipo", v)} ops={[["nenhum", "Sem destaque"], ["cor", "Cor"], ["caixa", "Caixa"], ["maior", "Maior"], ["sublinhado", "Sublinhado"]]} />
      {e.destaqueTipo !== "nenhum" && <>
        <Cor t="Cor do destaque" v={e.destaque} on={(v) => set("destaque", v)} />
        <Num t="Brilho das outras palavras %" v={e.opacidadeOutras} min={20} max={100} step={5} on={(v) => set("opacidadeOutras", v)} />
      </>}

      <Secao t="Título do vídeo" />
      <Chk t="Mostrar título" v={e.headline} on={(v) => set("headline", v)} />
      {!!e.headline && <>
        <p className="text-[11px] text-[#9a9aa3]">O texto do título é criado pela IA para cada vídeo e pode ser trocado na aprovação. Aqui você define a aparência.</p>
        <Sel t="Fonte" v={e.tituloFonte} on={(v) => set("tituloFonte", v)} ops={FONTES.map((f) => [f, f])} />
        <Sel t="Peso" v={e.tituloPeso} on={(v) => set("tituloPeso", Number(v))} ops={[["400", "Normal"], ["600", "Semi-negrito"], ["700", "Negrito"], ["900", "Extra-negrito"]]} />
        <Num t="Tamanho" v={e.tituloTamanho} min={40} max={120} step={2} on={(v) => set("tituloTamanho", v)} />
        <Num t="Posição vertical %" v={e.tituloPosY} min={5} max={85} on={(v) => set("tituloPosY", v)} />
        <Cor t="Cor do texto" v={e.tituloCorTexto} on={(v) => set("tituloCorTexto", v)} />
        <Chk t="Caixa atrás do texto" v={e.tituloFundo} on={(v) => set("tituloFundo", v)} />
        {e.tituloFundo ? <Cor t="Cor da caixa" v={e.tituloCorFundo} on={(v) => set("tituloCorFundo", v)} /> : <Num t="Contorno preto" v={e.tituloContorno} min={0} max={10} on={(v) => set("tituloContorno", v)} />}
        <Chk t="MAIÚSCULAS" v={e.tituloMaiusculas} on={(v) => set("tituloMaiusculas", v)} />
        <Num t={Number(e.tituloDuracao) === 0 ? "Tempo na tela: o vídeo todo — segundos" : "Tempo na tela no começo (s; 0 = o vídeo todo)"} v={e.tituloDuracao} min={0} max={10} step={0.2} on={(v) => set("tituloDuracao", v)} />
      </>}

      <Secao t="Vídeo" />
      <div className="grid grid-cols-2 gap-2"><Chk t="Barra de progresso" v={e.barraProgresso} on={(v) => set("barraProgresso", v)} /><Chk t="Zoom nos destaques" v={e.zoom} on={(v) => set("zoom", v)} /></div>

      <Secao t="Chamada final (CTA)" />
      <Chk t="Mostrar CTA" v={e.ctaAtivo} on={(v) => set("ctaAtivo", v)} />
      {!!e.ctaAtivo && <>
        <Campo t="Texto"><input className={inp} value={String(e.cta)} onChange={(ev) => set("cta", ev.target.value)} /></Campo>
        <Num t="Duração no final (s)" v={e.ctaDuracao} min={1} max={10} step={0.5} on={(v) => set("ctaDuracao", v)} />
        <div className="grid grid-cols-2 gap-2"><Cor t="Cor do texto" v={e.ctaCorTexto} on={(v) => set("ctaCorTexto", v)} /><Cor t="Cor do fundo" v={e.ctaCorFundo} on={(v) => set("ctaCorFundo", v)} /></div>
        <Sel t="Fonte" v={e.ctaFonte} on={(v) => set("ctaFonte", v)} ops={FONTES.map((f) => [f, f])} />
        <Num t="Tamanho" v={e.ctaTamanho} min={30} max={90} on={(v) => set("ctaTamanho", v)} />
        <Opcoes t="Posição" v={e.ctaPos} on={(v) => set("ctaPos", v)} ops={[["topo", "Topo"], ["meio", "Meio"], ["baixo", "Baixo"]]} />
      </>}
    </>); break; }
    case "cortes": form = (<>
      <Sel t="Resultado" v={c.resultado} on={(v) => set("resultado", v)} ops={[["cortes", "Cortes curtos"], ["inteiro", "Vídeo inteiro editado"]]} />
      {c.resultado === "cortes" && <><Num t="Quantidade de cortes" v={c.quantidade} min={1} max={10} on={(v) => set("quantidade", v)} /><Num t="Duração máxima (s)" v={c.duracaoMax} min={15} max={90} step={5} on={(v) => set("duracaoMax", v)} /></>}
      <Chk t="Remover pausas" v={c.removerPausas} on={(v) => set("removerPausas", v)} /><Chk t="Remover frases repetidas" v={c.removerRepeticoes} on={(v) => set("removerRepeticoes", v)} />
      <Enquadramento c={c} set={set} />
    </>); break;
    case "noticia": form = (<>
      <Chk t="Imagens de apoio (banco de imagens)" v={c.imagens} on={(v) => set("imagens", v)} />
      {!!c.imagens && <Num t="Máximo de imagens" v={c.maxImagens} min={1} max={10} on={(v) => set("maxImagens", v)} />}
      <Chk t="Remover pausas" v={c.removerPausas} on={(v) => set("removerPausas", v)} /><Enquadramento c={c} set={set} />
    </>); break;
    case "react": form = (<>
      <p className="text-[12px] text-[#9a9aa3]">Na pasta Viral: 1 arquivo “react Título 18.12 18h” + quantos “Viral Título 18.12 18h” quiser (pode numerar: “Viral 2 Título…”). Sai 1 vídeo por viral, um a cada dia a partir do horário do nome.</p>
      <Sel t="Layout" v={c.layout} on={(v) => set("layout", v)} ops={[["empilhado", "Viral em cima, reação embaixo"], ["pip", "Viral na tela toda, reação em janelinha"]]} />
      <Num t="Volume do viral %" v={c.volumeViral} min={0} max={100} on={(v) => set("volumeViral", v)} /><Enquadramento c={c} set={set} />
    </>); break;
    case "combinar": form = (<><Num t="Quantas combinações gerar" v={c.quantidade} min={1} max={12} on={(v) => set("quantidade", v)} /><Enquadramento c={c} set={set} /></>); break;
    case "comprimir": form = <Sel t="Qualidade" v={c.qualidade} on={(v) => set("qualidade", v)} ops={[["alta", "Alta (arquivo maior)"], ["media", "Média (recomendado)"], ["leve", "Leve (arquivo menor)"]]} />; break;
    case "aprovacao": form = (<>
      <Sel t="Modo" v={c.modo} on={(v) => set("modo", v)} ops={[["manual", "Manual — alguém aprova"], ["automatica", "Automática pela nota da IA"]]} />
      {c.modo === "automatica" && <Num t="Nota mínima" v={c.notaMin} min={5} max={10} on={(v) => set("notaMin", v)} />}
      <Sel t="Quem aprova" v={c.quemAprova} on={(v) => set("quemAprova", v)} ops={[["eu", "Só eu"], ["equipe", "Eu ou quem tem permissão de aprovar"]]} />
      <Chk t="Me avisar no WhatsApp (número do Bruninho)" v={c.avisarWhats} on={(v) => set("avisarWhats", v)} />
    </>); break;
    case "publicar": form = (<>
      <span className={lbl}>Contas da Vizard (nenhuma marcada = usa as da configuração geral)</span>
      {p.contas.length ? p.contas.map((x) => {
        const sel = ((c.contas as string[]) ?? []).includes(x.id);
        return <Chk key={x.id} t={`${x.platform} · ${x.username}`} v={sel} on={(v) => set("contas", v ? [...((c.contas as string[]) ?? []), x.id] : ((c.contas as string[]) ?? []).filter((i) => i !== x.id))} />;
      }) : <p className="text-[12px] text-[#9a9aa3]">Carregando contas…</p>}
      <Sel t="Quando publicar" v={c.quando} on={(v) => set("quando", v)} ops={[["nome", "No horário do nome do arquivo"], ["imediato", "Assim que aprovar"]]} />
    </>); break;
  }
  return (
    <div className="absolute right-0 top-0 z-10 flex h-full w-[320px] flex-col border-l border-[#2a2a30] bg-[#111113]">
      <div className="flex items-center justify-between border-b border-[#2a2a30] px-3 py-2">
        <div><div className="text-[13px] font-semibold text-white">{p.n.data.numero}. {d.nome}</div><div className="text-[11px] text-[#9a9aa3]">{d.desc}</div></div>
        <button onClick={p.onFechar} className="text-[#9a9aa3] hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      <div className="flex gap-1 border-b border-[#2a2a30] px-2">
        {([["config", "Configuração"], ["visual", "Visualização"], ["conexoes", "Conexões"]] as const).map(([k, t]) => (
          <button key={k} onClick={() => setAba(k)} className={`px-2 py-2 text-[12px] ${aba === k ? "border-b-2 border-[#39ff14] text-white" : "text-[#9a9aa3]"}`}>{t}</button>
        ))}
      </div>
      <div ref={rolagem} className="flex-1 space-y-3 overflow-y-auto p-3">
        <fieldset disabled={!p.podeEditar} className="space-y-3">
          {aba === "config" && form}
        </fieldset>
        {aba === "visual" && (p.n.data.tipo === "estilo" ? (
          <div className="space-y-4">
            <div><div className="mb-2 text-center text-[11px] text-[#9a9aa3]">Estilo atual</div><PreviaEstilo c={{ ...ESTILO_BASE, ...(c as Partial<EstiloCfg>) }} /></div>
            <div className="border-t border-[#2a2a30] pt-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#9a9aa3]">Modelos salvos</div>
              {modelos.length ? (
                <div className="grid grid-cols-2 gap-3">
                  {modelos.map((m) => (
                    <button key={m.id} type="button" disabled={!p.podeEditar} title="Aplicar este modelo" onClick={() => p.onCfg({ ...ESTILO_BASE, ...m.config })}
                      className="rounded-lg border border-[#2a2a30] p-2 text-left hover:border-[#39ff14] disabled:opacity-60">
                      <div className="mx-auto h-[181px] w-[102px] overflow-hidden"><div style={{ transform: "scale(0.6)", transformOrigin: "top left", width: 170 }}><PreviaEstilo c={{ ...ESTILO_BASE, ...(m.config as Partial<EstiloCfg>) }} /></div></div>
                      <div className="mt-1.5 truncate text-center text-[11px] text-white">{m.nome}</div>
                    </button>
                  ))}
                </div>
              ) : <p className="text-[11px] text-[#9a9aa3]">Nenhum modelo salvo ainda. Na aba Configuração, dê um nome e clique em “Salvar como modelo”.</p>}
              {modelos.length > 0 && <p className="mt-2 text-[11px] text-[#9a9aa3]">Clique num modelo para aplicar neste fluxo. Depois clique em Salvar.</p>}
            </div>
          </div>
        ) : <div className="space-y-1 text-[12px] text-[#c9c9cf]">{resumo(p.n.data.tipo, c, p.contas).map((l, i) => <div key={i}>• {l}</div>)}</div>)}
        {aba === "conexoes" && (minhas.length ? minhas.map((e) => (
          <div key={e.id} className="flex items-center justify-between rounded-md border border-[#2a2a30] px-2 py-1.5 text-[12px] text-[#c9c9cf]">
            <span>{e.source === p.n.id ? `→ ${nome(e.target)}` : `← ${nome(e.source)}`}</span>
            {p.podeEditar && <button onClick={() => p.onDesligar(e.id)} className="text-[#9a9aa3] hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>}
          </div>
        )) : <p className="text-[12px] text-[#9a9aa3]">Sem conexões. Arraste de uma bolinha de saída até uma de entrada.</p>)}
      </div>
      {p.podeEditar && <div className="border-t border-[#2a2a30] p-3"><button onClick={p.onApagar} className="flex w-full items-center justify-center gap-1.5 rounded-md border border-red-900/60 py-1.5 text-[12px] text-red-400 hover:bg-red-950/40"><Trash2 className="h-3.5 w-3.5" /> Apagar bloco</button></div>}
    </div>
  );
}

/* ---------- Editor ---------- */
function Editor({ fluxo, contas, podeEditar, onSalvo, conta }: { fluxo: Fluxo; contas: ContaVz[]; podeEditar: boolean; onSalvo: (f: Fluxo[]) => void; conta: string }) {
  const [nodes, setNodes] = useState<N[]>(() => paraNodes(fluxo.nodes));
  const [edges, setEdges] = useState<Edge[]>(() => paraEdges(fluxo.edges));
  const [sel, setSel] = useState<string | null>(null);
  const [lib, setLib] = useState(false);
  const [sujo, setSujo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const rf = useReactFlow();

  const renumerar = (ns: N[]) => ns.map((n, i) => (n.data.numero === i + 1 ? n : { ...n, data: { ...n.data, numero: i + 1 } }));
  const onNodesChange = useCallback((ch: NodeChange<N>[]) => {
    setNodes((ns) => renumerar(applyNodeChanges(ch, ns)));
    if (ch.some((c) => c.type !== "select" && c.type !== "dimensions")) setSujo(true);
  }, []);
  const onEdgesChange = useCallback((ch: EdgeChange[]) => { setEdges((es) => applyEdgeChanges(ch, es)); if (ch.some((c) => c.type !== "select")) setSujo(true); }, []);
  const onConnect = useCallback((c: Connection) => {
    setEdges((es) => addEdge({ ...c, id: `${c.source}-${c.sourceHandle}-${c.target}-${c.targetHandle}`, style: { stroke: "#F97316", strokeWidth: 2 } }, es.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle))));
    setSujo(true);
  }, []);
  const conexaoValida = useCallback((c: Connection | Edge) => c.sourceHandle === c.targetHandle || (c.sourceHandle === "videos" && c.targetHandle === "midia") || (c.sourceHandle === "aprovado" && c.targetHandle === "midia") || (c.sourceHandle === "video" && c.targetHandle === "videos") || (c.sourceHandle === "videos" && c.targetHandle === "videos"), []);

  const adicionar = (t: TipoBloco) => {
    if (BLOCOS[t].unico && nodes.some((n) => n.data.tipo === t)) { setMsg(`Já existe um bloco ${BLOCOS[t].nome} neste fluxo.`); return; }
    const centro = rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const id = `${t}-${Math.random().toString(36).slice(2, 7)}`;
    setNodes((ns) => renumerar([...ns, { id, type: "bloco", position: { x: centro.x - 115, y: centro.y - 60 }, data: { tipo: t, config: BLOCOS[t].config(), numero: 0 } }]));
    setSel(id); setLib(false); setSujo(true);
  };
  const apagar = (id: string) => { setNodes((ns) => renumerar(ns.filter((n) => n.id !== id))); setEdges((es) => es.filter((e) => e.source !== id && e.target !== id)); setSel(null); setSujo(true); };

  const salvar = async (extra?: Record<string, unknown>) => {
    setMsg("Salvando…");
    const r = await fetch("/api/esteira/fluxos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conta, tipo: fluxo.tipo, nodes: deNodes(nodes), edges: deEdges(edges), ...extra }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { setMsg(j.error ?? "Não consegui salvar."); return; }
    setSujo(false); setMsg("Fluxo salvo."); onSalvo(j.fluxos);
  };
  const restaurar = async () => {
    if (!window.confirm("Voltar este fluxo para o modelo pronto? As mudanças feitas aqui se perdem.")) return;
    const m = modelo(fluxo.tipo); setNodes(paraNodes(m.nodes)); setEdges(paraEdges(m.edges)); setSel(null); setSujo(true); setMsg("Modelo carregado — clique em Salvar.");
  };

  const problemas = useMemo(() => resolver(fluxo.tipo, deNodes(nodes), deEdges(edges)).problemas, [nodes, edges, fluxo.tipo]);
  const nsel = nodes.find((n) => n.id === sel);
  const grupos = useMemo(() => {
    const g: Record<string, TipoBloco[]> = {};
    (Object.keys(BLOCOS) as TipoBloco[]).forEach((t) => { (g[BLOCOS[t].grupo] ??= []).push(t); });
    return g;
  }, []);

  useEffect(() => {
    if (!sujo) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [sujo]);

  return (
    <div className="relative h-[620px] overflow-hidden rounded-xl border border-[#2a2a30] bg-[#0b0b0d]">
      <ReactFlow<N, Edge> nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
        isValidConnection={conexaoValida} onNodeClick={(_, n) => setSel(n.id)} onPaneClick={() => { setSel(null); setLib(false); }}
        nodesDraggable={podeEditar} nodesConnectable={podeEditar} elementsSelectable deleteKeyCode={podeEditar ? ["Delete", "Backspace"] : null}
        defaultEdgeOptions={{ style: { stroke: "#F97316", strokeWidth: 2 } }} fitView fitViewOptions={{ padding: 0.2 }} minZoom={0.3} maxZoom={1.6} proOptions={{ hideAttribution: true }} colorMode="dark">
        <Background color="#2a2a30" gap={22} size={1.2} />
        <Controls showInteractive={false} position="bottom-left" />
        <MiniMap pannable zoomable position="bottom-right" style={{ background: "#141416", marginRight: nsel ? 330 : 10 }} nodeColor={(n) => BLOCOS[(n.data as Dados).tipo].cor} maskColor="rgba(0,0,0,0.6)" />
      </ReactFlow>

      {/* Barra superior */}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2">
        {podeEditar && <button onClick={() => setLib((v) => !v)} className="flex h-8 items-center gap-1.5 rounded-md bg-[#39ff14] px-3 text-[12px] font-semibold text-black hover:brightness-110"><Plus className="h-4 w-4" /> Adicionar bloco</button>}
        {podeEditar && <button disabled={!sujo} onClick={() => salvar()} className="flex h-8 items-center gap-1.5 rounded-md border border-[#2a2a30] bg-[#141416] px-3 text-[12px] text-white disabled:opacity-40"><Save className="h-3.5 w-3.5" /> Salvar</button>}
        {podeEditar && <button onClick={restaurar} className="flex h-8 items-center gap-1.5 rounded-md border border-[#2a2a30] bg-[#141416] px-3 text-[12px] text-[#9a9aa3] hover:text-white"><RotateCcw className="h-3.5 w-3.5" /> Modelo pronto</button>}
        {podeEditar && <button onClick={() => salvar({ ativo: !fluxo.ativo })} className={`flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12px] ${fluxo.ativo ? "border-emerald-800 text-emerald-400" : "border-[#2a2a30] text-[#9a9aa3]"}`}><Power className="h-3.5 w-3.5" /> {fluxo.ativo ? "Fluxo ligado" : "Fluxo desligado"}</button>}
        {sujo && <span className="text-[11px] text-amber-400">alterações não salvas</span>}
        {msg && <span className="text-[11px] text-[#9a9aa3]">{msg}</span>}
      </div>
      {problemas.length > 0 && (
        <div className="absolute left-3 top-14 z-10 max-w-[360px] rounded-md border border-amber-900/60 bg-amber-950/60 px-3 py-2 text-[11px] text-amber-300">{problemas.map((p, i) => <div key={i}>⚠ {p}</div>)}</div>
      )}

      {/* Biblioteca de blocos */}
      {lib && (
        <div className="absolute left-3 top-14 z-20 max-h-[540px] w-[280px] overflow-y-auto rounded-lg border border-[#2a2a30] bg-[#141416] p-2 shadow-2xl">
          {Object.entries(grupos).map(([g, ts]) => (
            <div key={g} className="mb-2">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6b6b73]">{g}</div>
              {ts.map((t) => (
                <button key={t} onClick={() => adicionar(t)} className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-[#1f1f23]">
                  {(() => { const Icone = ICONES[t]; return <Icone className="mt-0.5 h-4 w-4 shrink-0 text-white" />; })()}
                  <span><span className="block text-[12px] text-white">{BLOCOS[t].nome}</span><span className="block text-[11px] text-[#9a9aa3]">{BLOCOS[t].desc}</span></span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {nsel && <Painel key={nsel.id} n={nsel} nodes={nodes} ligacoes={edges} contas={contas} podeEditar={podeEditar}
        onCfg={(c) => { setNodes((ns) => ns.map((n) => (n.id === nsel.id ? { ...n, data: { ...n.data, config: c } } : n))); setSujo(true); }}
        onApagar={() => apagar(nsel.id)} onFechar={() => setSel(null)} onDesligar={(id) => { setEdges((es) => es.filter((e) => e.id !== id)); setSujo(true); }} />}
    </div>
  );
}

export function EditorFluxos({ contadores, conta = "cp" }: { contadores?: Partial<Record<TipoFluxo, string>>; conta?: string }) {
  const [fluxos, setFluxos] = useState<Fluxo[] | null>(null);
  const [papel, setPapel] = useState<string>("ver");
  const [aba, setAba] = useState<TipoFluxo>("cortes");
  const [contas, setContas] = useState<ContaVz[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/esteira/fluxos?conta=${encodeURIComponent(conta)}`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j.ok) { setFluxos(j.fluxos); setPapel(j.papel); } else setErro(j.error ?? "Erro ao carregar os fluxos"); }).catch(() => setErro("Erro ao carregar os fluxos"));
    fetch("/api/esteira", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "contas_vizard", conta }) })
      .then((r) => r.json()).then((j) => { if (j?.contas) { const cs = (j.contas as (ContaVz & { status?: string })[]).filter((c) => !c.status || /conect|active|ok|normal/i.test(c.status)); setContas(cs); (globalThis as { __contasVz?: ContaVz[] }).__contasVz = cs; } }).catch(() => {});
  }, [conta]);

  if (erro) return <div className="rounded-xl border border-red-900/60 p-4 text-sm text-red-400">{erro}</div>;
  if (!fluxos) return <div className="h-[620px] animate-pulse rounded-xl border border-[#2a2a30] bg-[#111113]" />;
  const f = fluxos.find((x) => x.tipo === aba)!;
  const podeEditar = papel === "dono" || papel === "editar" || papel === "aprovar";
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {ABAS.map((a) => {
          const x = fluxos.find((y) => y.tipo === a.id);
          return (
            <button key={a.id} type="button" onClick={() => setAba(a.id)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${aba === a.id ? "border-foreground/40 bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${x?.ativo ? "bg-emerald-400" : "bg-zinc-500"}`} />{a.nome}{contadores?.[a.id] ? <span className="opacity-60">· {contadores[a.id]}</span> : null}
            </button>
          );
        })}
        {f.atualizado_por && <span className="ml-auto text-[11px] text-muted-foreground">editado por {f.atualizado_por} em {new Date(f.updated_at).toLocaleString("pt-BR")}</span>}
        {!podeEditar && <span className="text-[11px] text-muted-foreground">Você só pode visualizar.</span>}
      </div>
      <ReactFlowProvider key={f.tipo}>
        <Editor fluxo={f} contas={contas} podeEditar={podeEditar} onSalvo={setFluxos} conta={conta} />
      </ReactFlowProvider>
    </div>
  );
}
