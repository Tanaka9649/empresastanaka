"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MessageCircle, Trash2, X } from "lucide-react";
import { KanbanBoard } from "@/components/kanban";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";

export type BoardStage = { id: string; label: string; color: string; sendsToMeta: boolean };
export type BoardLead = {
  id: string;
  stage: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  campaignName: string | null;
  adName: string | null;
  formName: string | null;
  createdAt: string;
  stageChangedAt: string | null;
  lostReason: string | null;
  notes: string | null;
  fields: Record<string, unknown>;
  history: { stage: string; at: string; by: string; meta?: string; error?: string }[];
  waHref: string | null;
};

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function ago(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${Math.max(m, 0)} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 dia" : `${d} dias`;
}

const META_LABEL: Record<string, string> = {
  enviado: "enviado ao Meta",
  erro: "erro ao enviar ao Meta",
  sem_conjunto: "Meta: conjunto de dados não configurado",
  sem_token: "Meta: token não configurado",
};

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; meta?: { meta?: string; error?: string } | null };
  if (!res.ok || !j.ok) throw new Error(j.error ?? "Não foi possível salvar");
  return j;
}

type BoardProps = { stages: BoardStage[]; leads: BoardLead[]; lostReasons: readonly string[]; notesPlaceholder: string; readOnly?: boolean; canDelete?: boolean };

export function PatientBoard({ stages, leads, lostReasons, notesPlaceholder, readOnly, canDelete }: BoardProps) {
  const router = useRouter();
  const [open, setOpen] = useState<BoardLead | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [reason, setReason] = useState(lostReasons[0]);
  const [detail, setDetail] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [removing, setRemoving] = useState<BoardLead | null>(null);
  const [busy, setBusy] = useState(false);
  const resolver = useRef<((v: string | null) => void) | null>(null);

  function flash(t: string) {
    setToast(t);
    setTimeout(() => setToast(null), 4000);
  }
  async function remove(lead: BoardLead) {
    setBusy(true);
    try {
      await post("/api/pacientes/delete", { leadId: lead.id });
      setRemoving(null);
      flash("Lead excluído");
      router.refresh();
    } catch (e) {
      flash(e instanceof Error ? e.message : "Erro ao excluir");
    } finally {
      setBusy(false);
    }
  }
  function askReason(name: string) {
    setAsking(name);
    setReason(lostReasons[0]);
    setDetail("");
    return new Promise<string | null>((resolve) => (resolver.current = resolve));
  }
  function answer(v: string | null) {
    resolver.current?.(v);
    resolver.current = null;
    setAsking(null);
  }

  return (
    <>
      <KanbanBoard
        readOnly={readOnly}
        columns={stages.map((s) => ({
          id: s.id,
          title: s.label,
          color: s.color,
          accent: s.id === "fechou" ? "ok" : s.id === "perdido" ? "bad" : undefined,
        }))}
        items={leads}
        columnOf={(l) => l.stage}
        headerExtra={(_, list) => <span className="num text-[11px] font-medium text-muted-foreground">{list.length}</span>}
        renderCard={(l) => (
          <>
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 break-words text-[13px] font-medium leading-snug">{l.name}</p>
              {canDelete && (
                <button
                  type="button"
                  className="-mr-1 -mt-1 shrink-0 rounded p-1 text-muted-foreground hover:bg-bad/10 hover:text-bad"
                  aria-label={`Excluir lead ${l.name}`}
                  title="Excluir lead"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRemoving(l);
                  }}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {l.phone && <p className="num truncate text-[11px] text-muted-foreground">{l.phone}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {l.city && <Badge className="max-w-full truncate">{l.city}</Badge>}
              <span className="text-[11px] text-muted-foreground">chegou há {ago(l.createdAt)}</span>
            </div>
            {l.stage === "perdido" && l.lostReason && <p className="mt-1.5 text-[11px] text-bad">{l.lostReason}</p>}
          </>
        )}
        onCardOpen={(l) => setOpen(l)}
        onMove={async (col, ids, movedId, from) => {
          let lostReason: string | undefined;
          if (col === "perdido" && col !== from) {
            const lead = leads.find((l) => l.id === movedId);
            const r = await askReason(lead?.name ?? "este lead");
            if (!r) return false;
            lostReason = r;
          }
          try {
            const j = await post("/api/pacientes/move", { leadId: movedId, stage: col, orderedIds: ids, lostReason });
            if (j.meta?.meta === "erro") flash(`Etapa salva, mas o Meta recusou: ${j.meta.error ?? "erro"}`);
            else if (j.meta?.meta === "enviado") flash("Etapa salva e enviada ao Meta ✓");
            router.refresh();
          } catch (e) {
            flash(e instanceof Error ? e.message : "Erro ao salvar");
            return false;
          }
        }}
        emptyText="Nenhum lead nesta etapa"
      />

      {open && <LeadDrawer lead={open} stages={stages} notesPlaceholder={notesPlaceholder} onClose={() => setOpen(null)} onSaved={() => router.refresh()} />}

      {asking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-label="Motivo da perda">
          <div className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-xl">
            <h3 className="text-sm font-semibold">Por que perdemos {asking}?</h3>
            <div className="mt-4 space-y-3">
              <Select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motivo">
                {lostReasons.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
              <Textarea rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Detalhe (opcional)" />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => answer(null)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={() => answer(detail.trim() ? `${reason}: ${detail.trim()}` : reason)}>
                Marcar como perdido
              </Button>
            </div>
          </div>
        </div>
      )}

      {removing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-label="Excluir lead">
          <div className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-xl">
            <h3 className="break-words text-sm font-semibold">Excluir {removing.name}?</h3>
            <p className="mt-2 text-xs text-muted-foreground">
              O lead sai do quadro e dos números. Eventos já enviados ao Meta não são desfeitos.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRemoving(null)} disabled={busy}>
                Cancelar
              </Button>
              <Button size="sm" onClick={() => remove(removing)} disabled={busy}>
                {busy ? "Excluindo…" : "Excluir"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-md bg-foreground px-4 py-2 text-xs text-background shadow-lg">
          {toast}
        </div>
      )}
    </>
  );
}

type DrawerProps = { lead: BoardLead; stages: BoardStage[]; notesPlaceholder: string; onClose: () => void; onSaved: () => void };

function LeadDrawer({ lead, stages, notesPlaceholder, onClose, onSaved }: DrawerProps) {
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const stageLabel = (id: string) => stages.find((s) => s.id === id)?.label ?? id;
  const answers = Object.entries(lead.fields).filter(([k]) => !/^(full_name|phone_number|email)$/i.test(k));

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await post("/api/pacientes/notes", { leadId: lead.id, notes });
      setMsg("Anotações salvas");
      onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onClose}>
      <aside
        className="h-full w-full max-w-md overflow-y-auto border-l border-border bg-card p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        aria-label={`Lead ${lead.name}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{lead.name}</h2>
            <p className="text-xs text-muted-foreground">
              {stageLabel(lead.stage)} · chegou em {fmtDateTime(lead.createdAt)}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {lead.waHref ? (
          <a
            href={lead.waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#25D366] px-3 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            <MessageCircle className="h-4 w-4" /> Chamar no WhatsApp
          </a>
        ) : (
          <p className="mt-4 rounded-md bg-bad/10 px-3 py-2 text-xs text-bad">Telefone para conferir: {lead.phone ?? "não informado"}</p>
        )}

        <dl className="mt-5 space-y-2 text-sm">
          {[
            ["Telefone", lead.phone],
            ["E-mail", lead.email],
            ["Cidade", lead.city],
            ["Campanha", lead.campaignName],
            ["Anúncio", lead.adName],
            ["Formulário", lead.formName],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
        </dl>

        {answers.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Respostas do formulário</h3>
            <dl className="space-y-2 text-sm">
              {answers.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k.replace(/_/g, " ")}</dt>
                  <dd>{String(v)}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section className="mt-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Anotações</h3>
          <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={notesPlaceholder} />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">{msg}</span>
            <Button size="sm" onClick={save} disabled={saving}>
              {saving ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        </section>

        {lead.history.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Histórico</h3>
            <ul className="space-y-1.5 text-xs">
              {[...lead.history].reverse().map((h, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2">
                  <span>
                    {stageLabel(h.stage)} <span className="text-muted-foreground">· {h.by}</span>
                  </span>
                  <span className="text-muted-foreground">
                    {fmtDateTime(h.at)}
                    {h.meta ? ` · ${META_LABEL[h.meta] ?? h.meta}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
