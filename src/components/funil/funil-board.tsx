"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Link2, Loader2, MousePointerClick, Plus, Scale, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHECKLIST, ETAPAS } from "@/lib/funil-dados";

type Peca = { id: string; etapa: number; titulo: string; formato: string; status: string; link_post: string | null; codigo: string; cliques: number; ramo: string | null };
type Cfg = { whatsapp: string | null; frase: string | null; palavra: string | null; checklist: Record<string, { nota?: number; corrigir?: string }> };

const FORMATOS = ["reels", "carrossel", "story", "enquete", "post", "vídeo"];
const STATUS: Record<string, { label: string; cls: string }> = {
  ideia: { label: "IDEIA", cls: "bg-white/[0.07] text-foreground" },
  produzindo: { label: "PRODUZINDO", cls: "bg-[#7C3AED] text-white" },
  revisao: { label: "REVISÃO JURÍDICA", cls: "bg-[#FFC53D] text-black" },
  publicado: { label: "PUBLICADO", cls: "bg-[#30A46C] text-white" },
};
const ORDEM = ["ideia", "produzindo", "revisao", "publicado"];

function PromptAnalise({ cfg }: { cfg: Cfg | null }) {
  return `Você é um estrategista de conteúdo e design para Instagram, especializado em funis de captação para advocacia e consultoria. Vou enviar o material de um funil de POSTAGENS (capas, primeiros frames, carrosséis, Reels, stories e legendas). Analise todo o visual desse funil, etapa por etapa, e diga o que corrigir.

CONTEXTO DE REFERÊNCIA
O funil de postagem foi adaptado de um funil de WhatsApp (conta CP Desenvolvimento, atendimento da advogada Sarah Charaf, tema auxílio-acidente): gatilho com frase fixa; registro (lead novo); apresentação da advogada; promessa ("vou analisar se você tem direito"); qualificação 1 (tempo desde o acidente: menos de 1 ano, mais de 1 ano, mais de 3 anos); qualificação 2 (vínculo: carteira assinada, trabalho rural, nenhum dos dois); micro-compromisso ("já está quase acabando"); prova (áudio de 10 s, áudio de 23 s e um vídeo); ação (link do Meu INSS); conversão (tags e evento de Pixel). No funil original as três respostas de cada pergunta levam ao mesmo bloco: verifique se isso se repete no funil de postagem.
Frase do gatilho usada no CTA: "${cfg?.frase ?? ""}".

EQUIVALÊNCIA PARA POSTAGEM
Gatilho -> Reel de gancho com CTA para o WhatsApp. Registro -> rastreio por peça. Apresentação -> primeiro frame ou slide 1. Promessa -> slide 2 ou primeiros segundos. Qualificação -> enquetes nos stories. Micro-compromisso -> indicador de progresso. Prova -> dois Reels curtos e um vídeo explicativo. Ação -> CTA visual único. Conversão -> evento medido.

ANALISE ESTES 10 BLOCOS, UM A UM
${CHECKLIST.map(([n, q], i) => `${i + 1}. ${n}: ${q}`).join("\n")}
Por fim, desenhe a sequência do funil em diagrama simples, sem linhas cruzadas, mostrando onde há ramificação real e onde o caminho é único.

CUIDADO JURÍDICO
O perfil é de escritório de advocacia. Sinalize qualquer peça que prometa resultado, garanta direito ou convide diretamente à contratação, para revisão jurídica antes de publicar. Não faça afirmação jurídica por conta própria.

FORMATO DA RESPOSTA
- Abra pelo problema mais grave, em uma frase.
- Marque cada afirmação com [Certo], [Provável] ou [Chutando].
- Dê nota de 0 a 10 por bloco, com um motivo de uma linha.
- Termine com 5 correções priorizadas: o que mudar, onde e o impacto esperado.
- Não elogie por cortesia. Se faltar material para algum bloco, diga qual e peça antes de supor.

MATERIAL QUE VOU ENVIAR
[cole aqui capas, prints dos primeiros frames, carrosséis, Reels, stories e legendas, na ordem do funil]`;
}

export function FunilBoard() {
  const conta = "cp";
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [nova, setNova] = useState<{ etapa: number; titulo: string; formato: string; ramo: string } | null>(null);
  const [wpp, setWpp] = useState("");
  const [frase, setFrase] = useState("");

  const aplicar = (j: { pecas: Peca[]; cfg: Cfg }) => {
    setPecas(j.pecas);
    setCfg(j.cfg);
  };
  const carregar = useCallback(async () => {
    const j = await (await fetch(`/api/funil?conta=${conta}`, { cache: "no-store" })).json();
    if (j.ok) {
      aplicar(j);
      setWpp(j.cfg.whatsapp ?? "");
      setFrase(j.cfg.frase ?? "");
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  async function acao(body: Record<string, unknown>) {
    setOcupado(true);
    setErro(null);
    try {
      const j = await (await fetch("/api/funil", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conta, ...body }) })).json();
      if (!j.ok) throw new Error(j.error);
      aplicar(j);
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falhou");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const copiar = async (txt: string, chave: string) => {
    await navigator.clipboard.writeText(txt);
    setCopiado(chave);
    setTimeout(() => setCopiado(null), 1500);
  };
  const linkCurto = (c: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/f/${c}`;
  const totalCliques = pecas.reduce((n, p) => n + p.cliques, 0);
  const triagem = pecas.filter((p) => p.etapa === 4);
  const ramosUnicos = new Set(triagem.map((p) => p.ramo).filter(Boolean)).size;
  const notas = CHECKLIST.map(([n]) => cfg?.checklist?.[n]?.nota).filter((x): x is number => typeof x === "number");
  const media = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1).replace(".", ",") : "–";

  return (
    <div className="space-y-6">
      {erro && (
        <div className="flex items-center justify-between rounded-md border border-[#E5484D]/40 bg-[#E5484D]/10 px-3 py-2 text-[13px]">
          {erro}<button onClick={() => setErro(null)}><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Números do topo */}
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          [String(pecas.length), "peças no funil"],
          [String(pecas.filter((p) => p.status === "publicado").length), "publicadas"],
          [String(totalCliques), "cliques no WhatsApp"],
          [`${ramosUnicos}`, "ramificações reais na triagem"],
        ].map(([v, l]) => (
          <div key={l} className="rounded-lg border border-border bg-card px-4 py-3">
            <div className="text-[22px] font-semibold num">{v}</div>
            <div className="text-[12px] text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>

      {/* A peça que liga os dois funis */}
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="mb-1 text-[14px] font-semibold">A peça que liga os dois funis</div>
        <p className="mb-3 text-[12px] text-muted-foreground">
          O funil do WhatsApp (ZapData) só começa com a frase exata do anúncio. Cada peça ganha um link curto que conta o clique e abre o WhatsApp com essa frase já preenchida.
        </p>
        <div className="grid gap-2 md:grid-cols-[200px_1fr_auto]">
          <input value={wpp} onChange={(e) => setWpp(e.target.value)} placeholder="WhatsApp com DDI e DDD (5534…)" className="h-8 rounded-md border border-border bg-transparent px-2.5 text-[13px]" />
          <input value={frase} onChange={(e) => setFrase(e.target.value)} placeholder="Frase do gatilho" className="h-8 rounded-md border border-border bg-transparent px-2.5 text-[13px]" />
          <Button size="sm" disabled={ocupado} onClick={() => acao({ acao: "config", whatsapp: wpp, frase })}>Salvar</Button>
        </div>
        {!cfg?.whatsapp && <p className="mt-2 text-[12px] text-[#FFCC4D]">Falta o número do WhatsApp da CP: sem ele os links das peças não abrem a conversa.</p>}
      </div>

      {/* Quadro das 8 etapas */}
      <div className="overflow-x-auto pb-2">
        <div className="flex min-w-max gap-2.5">
          {ETAPAS.map((e) => {
            const lista = pecas.filter((p) => p.etapa === e.n);
            return (
              <div key={e.n} className="flex w-[264px] shrink-0 flex-col rounded-lg bg-white/[0.04] p-2">
                <div className="flex h-10 items-center gap-2 px-1">
                  <span className="rounded-sm bg-white/[0.07] px-1.5 py-0.5 text-[12px] font-medium uppercase text-foreground">{e.n} · {e.nome}</span>
                  <span className="text-[12px] text-text-3">{lista.length}</span>
                </div>
                <p className="px-1 text-[12px] leading-snug text-muted-foreground">{e.desc}</p>
                <p className="mb-2 mt-1 px-1 text-[12px] text-[#B18CFF]">Medir: {e.medir}</p>
                {e.n === 4 && lista.length > 0 && ramosUnicos < 2 && (
                  <p className="mb-2 rounded-md border border-[#FFC53D]/40 bg-[#FFC53D]/10 px-2 py-1.5 text-[11px] text-[#FFCC4D]">
                    Todas as opções seguem o mesmo caminho. Marque em cada peça a opção da enquete que ela atende.
                  </p>
                )}
                <div className="space-y-2">
                  {lista.map((p) => {
                    const st = STATUS[p.status] ?? STATUS.ideia;
                    const prox = ORDEM[(ORDEM.indexOf(p.status) + 1) % ORDEM.length];
                    return (
                      <div key={p.id} className="rounded-lg bg-card p-3 ring-1 ring-inset ring-white/[0.08]">
                        <div className="text-[14px] font-medium leading-snug">{p.titulo}</div>
                        {p.ramo && <div className="mt-1 text-[12px] text-muted-foreground">Opção: {p.ramo}</div>}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <button type="button" title="Avançar status" onClick={() => acao({ acao: "atualizar", id: p.id, status: prox })}
                            className={`h-5 rounded-sm px-1.5 text-[11px] font-medium ${st.cls}`}>{st.label}</button>
                          <span className="h-5 rounded-sm bg-white/[0.07] px-1.5 text-[11px] leading-5 text-muted-foreground">{p.formato}</span>
                          <span className="flex items-center gap-1 text-[12px] text-muted-foreground"><MousePointerClick className="h-3.5 w-3.5" /> {p.cliques}</span>
                        </div>
                        <div className="mt-2 flex items-center gap-1">
                          <button type="button" onClick={() => copiar(linkCurto(p.codigo), p.id)} title="Copiar link do CTA"
                            className="flex h-6 items-center gap-1 rounded-sm border border-border px-1.5 text-[11px] text-muted-foreground hover:text-foreground">
                            {copiado === p.id ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />} /f/{p.codigo}
                          </button>
                          {p.link_post ? (
                            <a href={p.link_post} target="_blank" rel="noreferrer" className="flex h-6 w-6 items-center justify-center rounded-sm border border-border text-muted-foreground hover:text-foreground" title="Ver post"><ExternalLink className="h-3 w-3" /></a>
                          ) : (
                            <button type="button" className="h-6 rounded-sm border border-border px-1.5 text-[11px] text-text-3 hover:text-foreground"
                              onClick={() => { const l = prompt("Link do post publicado:"); if (l) acao({ acao: "atualizar", id: p.id, link_post: l, status: "publicado" }); }}>+ link do post</button>
                          )}
                          <button type="button" className="ml-auto flex h-6 w-6 items-center justify-center rounded-sm text-text-3 hover:text-[#FF8589]" title="Excluir"
                            onClick={() => confirm("Excluir esta peça?") && acao({ acao: "excluir", id: p.id })}><Trash2 className="h-3 w-3" /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {nova?.etapa === e.n ? (
                  <div className="mt-2 space-y-1.5 rounded-lg bg-card p-2 ring-1 ring-inset ring-white/[0.08]">
                    <input autoFocus value={nova.titulo} onChange={(ev) => setNova({ ...nova, titulo: ev.target.value })} placeholder="Título da peça" className="h-7 w-full rounded-sm border border-border bg-transparent px-2 text-[13px]" />
                    <select value={nova.formato} onChange={(ev) => setNova({ ...nova, formato: ev.target.value })} className="h-7 w-full rounded-sm border border-border bg-card px-1 text-[13px]">
                      {FORMATOS.map((f) => <option key={f}>{f}</option>)}
                    </select>
                    {e.n === 4 && <input value={nova.ramo} onChange={(ev) => setNova({ ...nova, ramo: ev.target.value })} placeholder="Opção da enquete (ex.: mais de 3 anos)" className="h-7 w-full rounded-sm border border-border bg-transparent px-2 text-[13px]" />}
                    <div className="flex gap-1.5">
                      <Button size="sm" disabled={ocupado || !nova.titulo.trim()} onClick={async () => { if (await acao({ acao: "nova", ...nova })) setNova(null); }}>
                        {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Adicionar"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setNova(null)}>Cancelar</Button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setNova({ etapa: e.n, titulo: "", formato: e.n === 4 ? "enquete" : "reels", ramo: "" })}
                    className="mt-2 flex items-center gap-1 px-1 text-[13px] font-medium text-muted-foreground hover:text-foreground">
                    <Plus className="h-3.5 w-3.5" /> Adicionar peça
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Checklist + prompt */}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="text-[14px] font-semibold">Checklist visual · 10 blocos</div>
            <div className="text-[12px] text-muted-foreground">média <span className="font-semibold text-foreground">{media}</span></div>
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="h-9 text-left text-[12px] font-medium text-text-3">
                <th className="w-8 pl-4 font-medium">#</th><th className="font-medium">Bloco</th><th className="w-20 font-medium">Nota 0–10</th><th className="pr-4 font-medium">Corrigir</th>
              </tr>
            </thead>
            <tbody>
              {CHECKLIST.map(([nome, pergunta], i) => {
                const it = cfg?.checklist?.[nome] ?? {};
                const salvar = (d: { nota?: number; corrigir?: string }) => acao({ acao: "config", checklist: { ...(cfg?.checklist ?? {}), [nome]: { ...it, ...d } } });
                return (
                  <tr key={nome} className="border-t border-border align-top">
                    <td className="py-2 pl-4 text-text-3">{i + 1}</td>
                    <td className="py-2 pr-3"><div className="font-medium">{nome}</div><div className="text-[12px] text-muted-foreground">{pergunta}</div></td>
                    <td className="py-2">
                      <input type="number" min={0} max={10} defaultValue={it.nota ?? ""} onBlur={(ev) => ev.target.value !== "" && salvar({ nota: Math.max(0, Math.min(10, +ev.target.value)) })}
                        className="h-7 w-14 rounded-sm border border-border bg-transparent px-2 text-[13px]" placeholder="–" />
                    </td>
                    <td className="py-2 pr-4">
                      <input defaultValue={it.corrigir ?? ""} onBlur={(ev) => ev.target.value !== (it.corrigir ?? "") && salvar({ corrigir: ev.target.value })}
                        className="h-7 w-full rounded-sm border border-border bg-transparent px-2 text-[13px]" placeholder="–" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="mb-1 text-[14px] font-semibold">Prompt de análise</div>
            <p className="mb-3 text-[12px] text-muted-foreground">Dê as notas do checklist primeiro. Depois copie o prompt, anexe as peças na ordem do funil e compare a nota da análise com a sua: diferença de 3 pontos ou mais pede outra revisão.</p>
            <Button size="sm" onClick={() => copiar(PromptAnalise({ cfg }), "prompt")}>
              {copiado === "prompt" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} Copiar prompt
            </Button>
          </div>
          <div className="rounded-lg border border-[#FFC53D]/30 bg-[#FFC53D]/[0.06] p-4 text-[12px] text-muted-foreground">
            <div className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-[#FFCC4D]"><Scale className="h-3.5 w-3.5" /> Revisão jurídica antes de publicar</div>
            Publicidade de advogado segue as regras da OAB. Evite promessa de resultado, garantia de direito e convite direto à contratação, e confirme os limites com a advogada responsável. Use o status <b>REVISÃO JURÍDICA</b> antes de <b>PUBLICADO</b>.
          </div>
        </div>
      </div>
    </div>
  );
}
