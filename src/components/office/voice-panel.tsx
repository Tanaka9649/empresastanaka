"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, MicOff, Send, Volume2 } from "lucide-react";

/* Conversa por voz com os agentes: reconhecimento de fala do Chrome + voz neural no servidor,
   com interrupção (se você falar enquanto o agente fala, ele para na hora). */

type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
const getSR = (): (new () => SR) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const VOICE_AGENTS = [
  { id: "ceo", name: "Bruno", role: "CEO" },
  { id: "trafego", name: "Eric", role: "Tráfego" },
  { id: "criativo", name: "Luiz", role: "Criativo" },
  { id: "social", name: "Anderson", role: "Social" },
  { id: "sdr", name: "Isabela", role: "SDR" },
  { id: "agenda", name: "Letícia", role: "Agenda" },
] as const;

type Phase = "parado" | "ouvindo" | "pensando" | "falando";
type Msg = { who: string; text: string };

export function VoicePanel({
  say,
  onMeetingCommand,
  meetingContext,
}: {
  say: (id: string, text: string, ms?: number) => void;
  /** Retorna true se tratou o comando (ex.: reunir/encerrar reunião) */
  onMeetingCommand: (text: string) => string | null;
  meetingContext: () => string;
}) {
  const [target, setTarget] = useState<string>("ceo");
  const [phase, setPhase] = useState<Phase>("parado");
  const [log, setLog] = useState<Msg[]>([]);
  const [typed, setTyped] = useState("");
  const [interim, setInterim] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<SR | null>(null);
  const bargeRef = useRef<SR | null>(null);
  const speakingRef = useRef(false);
  const targetRef = useRef(target);
  targetRef.current = target;

  const supported = !!getSR();
  const push = (m: Msg) => setLog((l) => [...l.slice(-7), m]);

  const stopAudio = useCallback(() => {
    speakingRef.current = false;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    try {
      bargeRef.current?.abort();
    } catch {
      /* ignora */
    }
    bargeRef.current = null;
  }, []);

  // eslint-disable-next-line prefer-const
  let handleUtterance: (text: string) => Promise<void>;

  /** Ouve enquanto o agente fala: na primeira palavra sua, corta o áudio e passa a te ouvir */
  const startBargeIn = useCallback(() => {
    const SRc = getSR();
    if (!SRc) return;
    const r = new SRc();
    r.lang = "pt-BR";
    r.continuous = false;
    r.interimResults = true;
    let cut = false;
    r.onresult = (e) => {
      let txt = "";
      let final = false;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        txt += e.results[i][0].transcript;
        if (e.results[i].isFinal) final = true;
      }
      if (!cut && txt.trim().length >= 3) {
        cut = true;
        speakingRef.current = false;
        if (audioRef.current) audioRef.current.pause();
        setPhase("ouvindo");
      }
      if (cut) setInterim(txt);
      if (final && cut) {
        setInterim("");
        void handleUtterance(txt.trim());
      }
    };
    r.onend = () => {
      // se ainda está falando e ninguém interrompeu, continua escutando
      if (speakingRef.current && !cut) {
        try {
          r.start();
        } catch {
          /* ignora */
        }
      }
    };
    r.onerror = () => {};
    bargeRef.current = r;
    try {
      r.start();
    } catch {
      /* ignora */
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const speak = useCallback(
    async (agent: string, text: string) => {
      stopAudio();
      setPhase("falando");
      try {
        const res = await fetch("/api/voz", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent, text }) });
        if (!res.ok) throw new Error();
        const url = URL.createObjectURL(await res.blob());
        const a = new Audio(url);
        audioRef.current = a;
        speakingRef.current = true;
        a.onended = () => {
          URL.revokeObjectURL(url);
          if (audioRef.current === a) {
            speakingRef.current = false;
            try {
              bargeRef.current?.abort();
            } catch {
              /* ignora */
            }
            setPhase("parado");
          }
        };
        await a.play();
        startBargeIn();
      } catch {
        setErr("Não consegui gerar a voz agora; a resposta ficou no balão.");
        setPhase("parado");
      }
    },
    [startBargeIn, stopAudio],
  );

  handleUtterance = async (text: string) => {
    if (!text) return;
    stopAudio();
    setErr(null);
    push({ who: "Você", text });
    // Comandos do escritório (reunir / encerrar)
    const local = onMeetingCommand(text);
    if (local) {
      push({ who: "Bruno", text: local });
      void speak("ceo", local);
      return;
    }
    const agent = targetRef.current;
    const name = VOICE_AGENTS.find((a) => a.id === agent)?.name ?? "Agente";
    setPhase("pensando");
    say(agent, "…", 60000);
    try {
      const res = await fetch(`/api/agente/${agent}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, context: meetingContext() }),
      });
      const j = (await res.json()) as { ok?: boolean; reply?: string; error?: string };
      if (!res.ok || !j.reply) throw new Error(j.error ?? "Sem resposta");
      push({ who: name, text: j.reply });
      say(agent, j.reply, Math.min(30000, 4000 + j.reply.length * 70));
      await speak(agent, j.reply);
    } catch (e) {
      say(agent, "Não consegui responder agora.", 4000);
      setErr(e instanceof Error ? e.message : "Falha ao falar com o agente.");
      setPhase("parado");
    }
  };

  const listen = () => {
    const SRc = getSR();
    if (!SRc) return;
    if (phase === "ouvindo") {
      recRef.current?.stop();
      return;
    }
    stopAudio();
    setErr(null);
    const r = new SRc();
    r.lang = "pt-BR";
    r.continuous = false;
    r.interimResults = true;
    r.onresult = (e) => {
      let txt = "";
      let final = false;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        txt += e.results[i][0].transcript;
        if (e.results[i].isFinal) final = true;
      }
      setInterim(txt);
      if (final) {
        setInterim("");
        void handleUtterance(txt.trim());
      }
    };
    r.onend = () => setPhase((p) => (p === "ouvindo" ? "parado" : p));
    r.onerror = (e) => {
      if (e.error === "not-allowed") setErr("Libere o microfone para este site no Chrome.");
      setPhase("parado");
    };
    recRef.current = r;
    setPhase("ouvindo");
    r.start();
  };

  useEffect(() => () => stopAudio(), [stopAudio]);

  const label: Record<Phase, string> = { parado: "Toque para falar", ouvindo: "Ouvindo… (toque para parar)", pensando: "Pensando…", falando: "Falando… (fale para interromper)" };

  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-muted-foreground">Falar com:</span>
        {VOICE_AGENTS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setTarget(a.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${target === a.id ? "bg-[#4c0d36] text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            {a.name} · {a.role}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={listen}
          disabled={!supported || phase === "pensando"}
          className={`relative flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 disabled:opacity-50 ${
            phase === "ouvindo" ? "bg-rose-600" : "bg-gradient-to-b from-[#6b1450] to-[#4c0d36]"
          }`}
          aria-label="Falar com o agente"
        >
          {phase === "ouvindo" && <span className="absolute inset-0 animate-ping rounded-full bg-rose-500/40" />}
          {phase === "pensando" ? <Loader2 className="h-6 w-6 animate-spin" /> : phase === "falando" ? <Volume2 className="h-6 w-6" /> : supported ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{supported ? label[phase] : "Reconhecimento de voz indisponível (use o Google Chrome)"}</p>
          <p className="truncate text-xs text-muted-foreground">{interim || "Ex.: “Bruno, reúne todo mundo na sala de reunião”"}</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const t = typed.trim();
            setTyped("");
            if (t) void handleUtterance(t);
          }}
          className="flex w-full items-center gap-2 sm:w-auto"
        >
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="ou digite aqui…"
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm sm:w-64"
          />
          <button type="submit" className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted hover:bg-muted/70" aria-label="Enviar">
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {err && <p className="mt-2 rounded-md bg-rose-500/10 px-3 py-1.5 text-xs text-rose-600">{err}</p>}
      {log.length > 0 && (
        <ul className="mt-3 max-h-48 space-y-1.5 overflow-y-auto border-t border-border pt-3 text-sm">
          {log.map((m, i) => (
            <li key={i}>
              <span className={`font-semibold ${m.who === "Você" ? "text-[#4c0d36] dark:text-pink-300" : ""}`}>{m.who}:</span> {m.text}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">Dica: com fone de ouvido a interrupção funciona melhor (o microfone não escuta a voz do agente).</p>
    </div>
  );
}
