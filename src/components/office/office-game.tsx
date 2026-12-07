"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Gamepad2, Megaphone, MonitorPlay, Palette, Users, ZoomIn, ZoomOut } from "lucide-react";
import { MeetingPanel } from "./meeting-panel";
import {
  CHARACTERS,
  CLOTHES,
  COLS,
  HAIRS,
  HAIR_STYLES,
  LOGO_RUG,
  LOUNGE_SPOTS,
  MEETING_ROOM,
  ROOMS,
  WANDER_AREAS,
  PLAYER_ID,
  ROWS,
  SKINS,
  SOLID,
  TILE,
  buildMap,
  inRect,
  type Look,
} from "./office-data";
import { drawBubbleS, drawChar, drawMap, drawTag, type Dir } from "./office-draw";
import { VoicePanel } from "./voice-panel";

const VIEW_W = 1440; // resolução interna do canvas
const VIEW_H = 900;
const ZOOMS = [1, 1.5, 2, 3, 4];
const SPEED = 5.5; // tiles por segundo
const STORE_KEY = "tmc-escritorio-v1";

type P = { x: number; y: number };
type Ent = {
  id: string;
  name: string;
  role: string;
  pos: P; // posição em tiles (float)
  tile: P; // tile atual (inteiro)
  path: P[];
  dir: Dir;
  walkT: number;
  /** Lazer: índice do lugar na sala de descanso e quando volta ao trabalho */
  lazer: { spot: number; until: number } | null;
};
type MeetingState = "livre" | "reunindo" | "em_reuniao" | "voltando";

const MAP = buildMap();
const walkable = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !SOLID.includes(MAP[y][x]);

function bfs(from: P, to: P): P[] {
  if (from.x === to.x && from.y === to.y) return [];
  const key = (p: P) => p.y * COLS + p.x;
  const prev = new Map<number, number>();
  const q: P[] = [from];
  prev.set(key(from), -1);
  while (q.length) {
    const c = q.shift()!;
    if (c.x === to.x && c.y === to.y) break;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const n = { x: c.x + dx, y: c.y + dy };
      if (!walkable(n.x, n.y) || prev.has(key(n))) continue;
      prev.set(key(n), key(c));
      q.push(n);
    }
  }
  if (!prev.has(key(to))) return [];
  const out: P[] = [];
  let k = key(to);
  while (k !== key(from)) {
    out.unshift({ x: k % COLS, y: Math.floor(k / COLS) });
    k = prev.get(k)!;
  }
  return out;
}

const isWanderer = (id: string) => !!CHARACTERS.find((c) => c.id === id)?.wanderer;
const isFixed = (id: string) => !!CHARACTERS.find((c) => c.id === id)?.fixed;
const isNpc = (id: string) => isWanderer(id) || isFixed(id);
function randomWanderTarget(): P {
  for (let i = 0; i < 50; i++) {
    const a = WANDER_AREAS[Math.floor(Math.random() * WANDER_AREAS.length)];
    const p = { x: a.x1 + Math.floor(Math.random() * (a.x2 - a.x1 + 1)), y: a.y1 + Math.floor(Math.random() * (a.y2 - a.y1 + 1)) };
    if (walkable(p.x, p.y)) return p;
  }
  return { x: 21, y: 9 };
}

type Looks = Record<string, Look>;
type Names = Record<string, string>;

function loadSaved(): { looks: Looks; names: Names } {
  const looks: Looks = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.look]));
  const names: Names = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.name]));
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as { looks?: Looks; names?: Names };
      Object.assign(looks, s.looks ?? {});
      Object.assign(names, s.names ?? {});
    }
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return { looks, names };
}

export function OfficeGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const entsRef = useRef<Ent[]>([]);
  const keysRef = useRef<Set<string>>(new Set());
  const bubblesRef = useRef<Record<string, { text: string; until: number }>>({});
  const looksRef = useRef<Looks>(Object.fromEntries(CHARACTERS.map((c) => [c.id, c.look])));
  const namesRef = useRef<Names>(Object.fromEntries(CHARACTERS.map((c) => [c.id, c.name])));
  const meetingRef = useRef<MeetingState>("livre");
  const controlRef = useRef(false);
  const wasInRoomRef = useRef(false);
  const nextBreakRef = useRef(0);
  const zoomRef = useRef(0); // índice em ZOOMS
  const camRef = useRef<P>({ x: (COLS * TILE) / 2, y: (ROWS * TILE) / 2 });
  const wanderAtRef = useRef(0);

  const [control, setControl] = useState(false);
  const [meeting, setMeeting] = useState<MeetingState>("livre");
  const [handsFree, setHandsFree] = useState(false);
  const handsFreeRef = useRef(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [zoomIdx, setZoomIdx] = useState(0);
  const [showPanel, setShowPanel] = useState(false);
  const inRoomPanelRef = useRef(false);
  const changeZoom = useCallback((d: number) => {
    const n = Math.max(0, Math.min(ZOOMS.length - 1, zoomRef.current + d));
    zoomRef.current = n;
    setZoomIdx(n);
  }, []);
  const [, force] = useState(0);

  const say = useCallback((id: string, text: string, ms = 5000) => {
    bubblesRef.current[id] = { text, until: performance.now() + ms };
  }, []);

  const setMeet = useCallback((m: MeetingState) => {
    meetingRef.current = m;
    setMeeting(m);
  }, []);

  /** Bruno reúne todo mundo na sala de reunião */
  const callMeeting = useCallback(
    (byVoice = false) => {
      if (meetingRef.current === "reunindo" || meetingRef.current === "em_reuniao") return;
      if (byVoice) say("ceo", "Tudo bem, senhor! Vou reunir o pessoal na sala de reunião.");
      else say("ceo", "Pessoal, reunião diária! Todos para a sala.");
      setMeet("reunindo");
      for (const e of entsRef.current) {
        const def = CHARACTERS.find((c) => c.id === e.id)!;
        if (e.id === PLAYER_ID || def.wanderer || def.fixed) continue;
        e.lazer = null;
        e.path = bfs(e.tile, def.seat);
      }
    },
    [say, setMeet],
  );

  const endMeeting = useCallback(() => {
    say("ceo", "Reunião encerrada. Bom trabalho, time!");
    setMeet("voltando");
    for (const e of entsRef.current) {
      const def = CHARACTERS.find((c) => c.id === e.id)!;
      if (e.id === PLAYER_ID || def.wanderer || def.fixed) continue;
      e.path = bfs(e.tile, def.desk);
    }
  }, [say, setMeet]);

  // Inicialização
  useEffect(() => {
    const saved = loadSaved();
    looksRef.current = saved.looks;
    namesRef.current = saved.names;
    entsRef.current = CHARACTERS.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      pos: { ...c.desk },
      tile: { ...c.desk },
      path: [],
      dir: c.id === PLAYER_ID ? "down" : "up",
      walkT: 0,
      lazer: null,
    }));
    force((n) => n + 1);
    say("ceo", "Bom dia, Tanaka! Quando quiser, é só chamar a reunião.", 6000);
  }, [say]);

  // Zoom pela roda do mouse (sem rolar a página)
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      changeZoom(e.deltaY < 0 ? 1 : -1);
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, [changeZoom]);

  // Teclado
  useEffect(() => {
    const MOVE = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", "W", "A", "S", "D"];
    const down = (e: KeyboardEvent) => {
      if (!controlRef.current) return;
      if (e.key === "Escape") {
        controlRef.current = false;
        setControl(false);
        keysRef.current.clear();
        return;
      }
      if (MOVE.includes(e.key)) {
        e.preventDefault();
        keysRef.current.add(e.key.toLowerCase());
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Laço do jogo
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    const logo = new Image();
    logo.src = "/office/pier7.png";
    let raf = 0;
    let last = performance.now();

    const occupied = (x: number, y: number, self: Ent) =>
      entsRef.current.some((o) => o !== self && o.tile.x === x && o.tile.y === y && o.path.length === 0);

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      // Entrada do jogador
      const player = entsRef.current.find((e) => e.id === PLAYER_ID);
      if (player && player.path.length === 0 && controlRef.current) {
        const k = keysRef.current;
        let d: P | null = null;
        let dir: Dir | null = null;
        if (k.has("arrowup") || k.has("w")) [d, dir] = [{ x: 0, y: -1 }, "up"];
        else if (k.has("arrowdown") || k.has("s")) [d, dir] = [{ x: 0, y: 1 }, "down"];
        else if (k.has("arrowleft") || k.has("a")) [d, dir] = [{ x: -1, y: 0 }, "left"];
        else if (k.has("arrowright") || k.has("d")) [d, dir] = [{ x: 1, y: 0 }, "right"];
        if (d && dir) {
          player.dir = dir;
          const n = { x: player.tile.x + d.x, y: player.tile.y + d.y };
          if (walkable(n.x, n.y) && !occupied(n.x, n.y, player)) player.path = [n];
        }
      }

      // Movimento de todos
      for (const e of entsRef.current) {
        const next = e.path[0];
        if (!next) continue;
        const dx = next.x - e.pos.x;
        const dy = next.y - e.pos.y;
        if (Math.abs(dx) > Math.abs(dy)) e.dir = dx > 0 ? "right" : "left";
        else if (dy !== 0) e.dir = dy > 0 ? "down" : "up";
        const dist = Math.hypot(dx, dy);
        const mv = SPEED * dt;
        e.walkT += dt;
        if (dist <= mv) {
          e.pos = { ...next };
          e.tile = { ...next };
          e.path.shift();
        } else {
          e.pos = { x: e.pos.x + (dx / dist) * mv, y: e.pos.y + (dy / dist) * mv };
        }
      }

      // Dayane circula pelas áreas comuns (sem interação)
      for (const e of entsRef.current) {
        if (!isWanderer(e.id) || e.path.length > 0) continue;
        if (now > wanderAtRef.current) {
          wanderAtRef.current = now + 2500 + Math.random() * 5000;
          e.path = bfs(e.tile, randomWanderTarget());
        }
      }

      // Rotina sem reunião: a maior parte do tempo nas mesas, às vezes uma pausa na sala de descanso
      if (meetingRef.current === "livre") {
        const agentsNow = entsRef.current.filter((e) => e.id !== PLAYER_ID && !isNpc(e.id));
        // quem terminou a pausa volta para a mesa
        for (const a of agentsNow) {
          if (a.lazer && now > a.lazer.until && a.path.length === 0) {
            const def = CHARACTERS.find((c) => c.id === a.id)!;
            const wasPing = LOUNGE_SPOTS[a.lazer.spot].act === "ping";
            a.lazer = null;
            a.path = bfs(a.tile, def.desk);
            // ping-pong acaba para os dois
            if (wasPing)
              for (const o of agentsNow)
                if (o.lazer && LOUNGE_SPOTS[o.lazer.spot].act === "ping") o.lazer.until = Math.min(o.lazer.until, now);
          }
        }
        // no máximo 2 agentes em lazer ao mesmo tempo; uma decisão a cada ~12 s
        if (now > nextBreakRef.current) {
          nextBreakRef.current = now + 9000 + Math.random() * 9000;
          const inLazer = agentsNow.filter((a) => a.lazer).length;
          const free = agentsNow.filter((a) => !a.lazer && a.path.length === 0);
          const taken = new Set(agentsNow.filter((a) => a.lazer).map((a) => a.lazer!.spot));
          if (inLazer === 0 && free.length >= 2 && Math.random() < 0.4) {
            // partida de ping-pong
            const [p1, p2] = free.sort(() => Math.random() - 0.5);
            const until = now + 20000 + Math.random() * 15000;
            const pingSpots = LOUNGE_SPOTS.map((sp, i) => ({ sp, i })).filter((o) => o.sp.act === "ping");
            [p1, p2].forEach((a, k) => {
              a.lazer = { spot: pingSpots[k].i, until };
              a.path = bfs(a.tile, pingSpots[k].sp);
            });
            say(p1.id, "Bora uma partida rápida de ping-pong?", 4000);
            setTimeout(() => say(p2.id, "Bora! Prepara pra perder 😄", 4000), 1200);
          } else if (inLazer < 2 && free.length > 0 && Math.random() < 0.55) {
            const tvSpot = LOUNGE_SPOTS.map((sp, i) => ({ sp, i })).find((o) => o.sp.act === "tv" && !taken.has(o.i));
            if (tvSpot) {
              const a = free[Math.floor(Math.random() * free.length)];
              a.lazer = { spot: tvSpot.i, until: now + 18000 + Math.random() * 15000 };
              a.path = bfs(a.tile, tvSpot.sp);
              const lines = ["Pausa de 5 min no videogame 🎮", "Só uma volta pela cidade no game!", "Já volto, vou descansar a cabeça."];
              say(a.id, lines[Math.floor(Math.random() * lines.length)], 4000);
            }
          }
        }
        // quem chegou ao lugar olha para a TV ou para a mesa de ping-pong
        for (const a of agentsNow) if (a.lazer && a.path.length === 0) a.dir = LOUNGE_SPOTS[a.lazer.spot].dir;
        // quem está na mesa olha para o computador
        for (const a of agentsNow) {
          const def = CHARACTERS.find((c) => c.id === a.id)!;
          if (!a.lazer && a.path.length === 0 && a.tile.x === def.desk.x && a.tile.y === def.desk.y) a.dir = "up";
        }
      }

      // Regras da reunião
      // Entrar na sala de reunião (vindo de fora) chama a reunião diária
      const inRoom = !!player && inRect(player.tile, MEETING_ROOM);
      if (inRoom && !wasInRoomRef.current && meetingRef.current === "livre") callMeeting(false);
      wasInRoomRef.current = inRoom;
      // TV da reunião abre ao entrar na sala e fecha ao sair
      if (inRoom !== inRoomPanelRef.current) {
        inRoomPanelRef.current = inRoom;
        setShowPanel(inRoom);
      }
      // Microfone aberto enquanto você estiver na sala com a reunião acontecendo
      const hf = inRoom && (meetingRef.current === "em_reuniao" || meetingRef.current === "reunindo");
      if (hf !== handsFreeRef.current) {
        handsFreeRef.current = hf;
        setHandsFree(hf);
      }
      const agents = entsRef.current.filter((e) => e.id !== PLAYER_ID && !isNpc(e.id));
      if (meetingRef.current === "reunindo" && agents.every((a) => a.path.length === 0)) {
        for (const a of agents) a.dir = a.pos.x < 34 ? "right" : a.pos.x > 39 ? "left" : a.pos.y < 14 ? "down" : "up";
        setMeet("em_reuniao");
        say("ceo", "Estamos todos aqui, Tanaka. Pode conduzir quando quiser.", 6000);
      }
      if (meetingRef.current === "voltando" && agents.every((a) => a.path.length === 0)) {
        for (const a of agents) a.dir = "up";
        setMeet("livre");
      }

      // Desenho
      // Câmera: no zoom 1 mostra o escritório inteiro; com zoom, segue você
      const base = Math.min(VIEW_W / (COLS * TILE), VIEW_H / (ROWS * TILE));
      const scale = base * ZOOMS[zoomRef.current];
      const target =
        zoomRef.current === 0 || !player
          ? { x: (COLS * TILE) / 2, y: (ROWS * TILE) / 2 }
          : { x: player.pos.x * TILE + 8, y: player.pos.y * TILE + 8 };
      const cam = camRef.current;
      cam.x += (target.x - cam.x) * Math.min(1, dt * 8);
      cam.y += (target.y - cam.y) * Math.min(1, dt * 8);
      const halfW = VIEW_W / scale / 2;
      const halfH = VIEW_H / scale / 2;
      const cx = COLS * TILE <= halfW * 2 ? (COLS * TILE) / 2 : Math.max(halfW, Math.min(COLS * TILE - halfW, cam.x));
      const cy = ROWS * TILE <= halfH * 2 ? (ROWS * TILE) / 2 : Math.max(halfH, Math.min(ROWS * TILE - halfH, cam.y));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#2a2230";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.setTransform(scale, 0, 0, scale, VIEW_W / 2 - cx * scale, VIEW_H / 2 - cy * scale);
      ctx.imageSmoothingEnabled = false;
      drawMap(ctx, MAP, now);
      // Logo da PIER7 no piso da recepção
      if (logo.complete && logo.naturalWidth > 0) {
        const L = LOGO_RUG;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = "#f8f5ef";
        ctx.beginPath();
        ctx.arc((L.x + L.size / 2) * TILE, (L.y + L.size / 2) * TILE, (L.size / 2) * TILE + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(logo, L.x * TILE, L.y * TILE, L.size * TILE, L.size * TILE);
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = 1;
      }
      const sorted = [...entsRef.current].sort((a, b) => a.pos.y - b.pos.y);
      for (const e of sorted) {
        const moving = e.path.length > 0;
        const frame = moving ? Math.floor(e.walkT * 8) : 0;
        const bob = moving ? 0 : Math.sin(now / 500 + e.pos.x) > 0.95 ? -1 : 0;
        drawChar(ctx, looksRef.current[e.id], e.pos.x * TILE, e.pos.y * TILE, isFixed(e.id) ? "down" : e.dir, frame, isFixed(e.id) ? 0 : bob, isFixed(e.id));
      }
      // bolinha de ping-pong quando os dois estão na mesa
      const players = entsRef.current.filter((e) => e.lazer && LOUNGE_SPOTS[e.lazer.spot].act === "ping" && e.path.length === 0);
      if (players.length === 2) {
        const t = (Math.sin(now / 260) + 1) / 2;
        const by = 23 * TILE + 12 + t * (3 * TILE - 14);
        const bx = 41 * TILE + 8 + Math.sin(now / 130) * 3;
        ctx.fillStyle = "#fb923c";
        ctx.fillRect(Math.round(bx), Math.round(by - Math.abs(Math.sin(now / 130)) * 4), 2, 2);
      }
      // Textos em coordenadas de tela: nítidos e legíveis em qualquer zoom
      const toScreen = (wx: number, wy: number) => ({ x: (wx - cx) * scale + VIEW_W / 2, y: (wy - cy) * scale + VIEW_H / 2 });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const tagSize = zoomRef.current >= 2 ? 22 : 18;
      for (const r of ROOMS) {
        const p = toScreen(((r.x1 + r.x2 + 1) / 2) * TILE, r.y2 * TILE + 4);
        drawTag(ctx, r.label, p.x, p.y, { tone: "room", size: tagSize - 2 });
      }
      for (const [label, wx, wy] of [
        ["Sala de reunião", 36.5 * TILE, 12 * TILE + 2],
        ["Sala de descanso", 33 * TILE, 27 * TILE + 4],
        ["Recepção PIER7", 14.5 * TILE, 25 * TILE + 4],
        ["Copa", 5 * TILE, 21 * TILE + 2],
      ] as const) {
        const p = toScreen(wx, wy);
        drawTag(ctx, label, p.x, p.y, { tone: "room", size: tagSize - 2 });
      }
      for (const e of sorted) {
        const name = namesRef.current[e.id] ?? e.name;
        const crowded = inRect(e.tile, MEETING_ROOM);
        const text = e.id === PLAYER_ID ? `${name} (você)` : crowded || !e.role ? name : `${name} · ${e.role}`;
        const p = toScreen(e.pos.x * TILE + 8, e.pos.y * TILE - 8);
        const dy = crowded && Math.round(e.pos.x) % 2 === 1 ? tagSize + 12 : 0;
        drawTag(ctx, text, p.x, p.y - tagSize - 14 - dy, { tone: e.id === PLAYER_ID ? "brand" : "dark", size: tagSize });
      }
      for (const e of sorted) {
        const b = bubblesRef.current[e.id];
        if (!b || b.until <= now) continue;
        const p = toScreen(e.pos.x * TILE + 8, e.pos.y * TILE - 8);
        drawBubbleS(ctx, b.text, p.x, p.y - tagSize - 18, VIEW_W);
      }
      // vinheta suave nas bordas
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.18)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [callMeeting, say, setMeet]);

  const toggleControl = () => {
    const v = !controlRef.current;
    controlRef.current = v;
    setControl(v);
    keysRef.current.clear();
    if (v) canvasRef.current?.focus();
  };

  // Botões de direção (toque)
  const press = (k: string, on: boolean) => {
    if (!controlRef.current) {
      controlRef.current = true;
      setControl(true);
    }
    if (on) keysRef.current.add(k);
    else keysRef.current.delete(k);
  };

  const saveLooks = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ looks: looksRef.current, names: namesRef.current }));
    } catch {
      /* ignora */
    }
  };
  const updateLook = (id: string, patch: Partial<Look>) => {
    looksRef.current = { ...looksRef.current, [id]: { ...looksRef.current[id], ...patch } };
    saveLooks();
    force((n) => n + 1);
  };

  const status: Record<MeetingState, string> = {
    livre: "Escritório em funcionamento",
    reunindo: "Bruno está reunindo o time na sala de reunião…",
    em_reuniao: "Reunião diária em andamento",
    voltando: "Time voltando para as mesas",
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2 shadow-sm">
        <ToolBtn onClick={toggleControl} active={control} tone="brand" icon={<Gamepad2 className="h-4 w-4" />}>
          {control ? "Controlando · Esc solta" : "Controlar personagem"}
        </ToolBtn>
        {meeting === "em_reuniao" || meeting === "reunindo" ? (
          <ToolBtn onClick={endMeeting} tone="danger" icon={<Users className="h-4 w-4" />}>
            Encerrar reunião
          </ToolBtn>
        ) : (
          <ToolBtn onClick={() => callMeeting(true)} tone="amber" icon={<Megaphone className="h-4 w-4" />}>
            Bruno, reúne todo mundo
          </ToolBtn>
        )}
        <ToolBtn onClick={() => setEditing(editing ? null : PLAYER_ID)} active={!!editing} tone="violet" icon={<Palette className="h-4 w-4" />}>
          Personalizar
        </ToolBtn>
        <ToolBtn onClick={() => setShowPanel((v) => !v)} active={showPanel} tone="brand" icon={<MonitorPlay className="h-4 w-4" />}>
          Números
        </ToolBtn>
        <div className="inline-flex items-center overflow-hidden rounded-lg border border-border bg-background">
          <button type="button" onClick={() => changeZoom(-1)} className="flex h-10 w-10 items-center justify-center hover:bg-muted" aria-label="Diminuir zoom">
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="num w-12 text-center text-xs font-semibold">{ZOOMS[zoomIdx]}x</span>
          <button type="button" onClick={() => changeZoom(1)} className="flex h-10 w-10 items-center justify-center hover:bg-muted" aria-label="Aumentar zoom">
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
        <span className="ml-auto inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-3 py-1.5 text-xs font-medium text-muted-foreground">
          <span
            className={`h-2 w-2 rounded-full ${
              meeting === "livre" ? "bg-emerald-500" : meeting === "em_reuniao" ? "animate-pulse bg-rose-500" : "animate-pulse bg-amber-500"
            }`}
          />
          {status[meeting]}
        </span>
      </div>

      <div className="relative overflow-hidden rounded-lg border border-border bg-black/5">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          onClick={() => {
            if (!controlRef.current) toggleControl();
          }}
          className="block w-full outline-none"
          style={{ imageRendering: "pixelated", aspectRatio: `${VIEW_W} / ${VIEW_H}` }}
          aria-label="Escritório 2D dos agentes"
        />
        {showPanel && <MeetingPanel onClose={() => setShowPanel(false)} />}
      </div>

      <VoicePanel
        say={say}
        handsFree={handsFree}
        context={() =>
          meetingRef.current === "em_reuniao"
            ? "Reunião diária na sala de reunião com o time todo. O Tanaka conduz; responda só ao que ele perguntou a você, sem chamar outros agentes."
            : "Tanaka está no escritório virtual."
        }
        onCommand={(t: string) => {
          const n = t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          if (/(encerr|termin|finaliz).{0,12}reuniao/.test(n)) {
            if (meetingRef.current === "livre") return "Não estamos em reunião agora, senhor.";
            endMeeting();
            return "Reunião encerrada. Todo mundo de volta ao trabalho!";
          }
          if (/(reune|reunir|reuna|chama|chame|junta|junte|bora).{0,30}(todo mundo|pessoal|time|equipe|sala de reuniao|reuniao)/.test(n)) {
            if (meetingRef.current === "reunindo" || meetingRef.current === "em_reuniao") return "O time já está na sala de reunião, senhor.";
            callMeeting(false);
            return "Tudo bem, senhor! Vou reunir o pessoal na sala de reunião.";
          }
          return null;
        }}
      />

      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          Setas ou WASD para andar · roda do mouse ou +/− para zoom (com zoom, a câmera segue você). Entre na <strong>sala de reunião</strong> para começar a reunião diária.
        </p>
        <div className="grid grid-cols-3 gap-1 md:hidden" aria-label="Direcional">
          <span />
          <DBtn onDown={() => press("arrowup", true)} onUp={() => press("arrowup", false)} icon={<ArrowUp className="h-4 w-4" />} />
          <span />
          <DBtn onDown={() => press("arrowleft", true)} onUp={() => press("arrowleft", false)} icon={<ArrowLeft className="h-4 w-4" />} />
          <DBtn onDown={() => press("arrowdown", true)} onUp={() => press("arrowdown", false)} icon={<ArrowDown className="h-4 w-4" />} />
          <DBtn onDown={() => press("arrowright", true)} onUp={() => press("arrowright", false)} icon={<ArrowRight className="h-4 w-4" />} />
        </div>
      </div>

      {editing && (
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setEditing(c.id)}
                className={`rounded-full px-3 py-1 text-xs ${editing === c.id ? "bg-brand text-white" : "bg-muted text-muted-foreground"}`}
              >
                {namesRef.current[c.id] ?? c.name} · {c.role}
              </button>
            ))}
          </div>
          <LookEditor
            look={looksRef.current[editing]}
            name={namesRef.current[editing] ?? ""}
            onName={(n) => {
              namesRef.current = { ...namesRef.current, [editing]: n.slice(0, 16) };
              saveLooks();
              force((x) => x + 1);
            }}
            onChange={(p) => updateLook(editing, p)}
          />
        </div>
      )}
    </div>
  );
}

const TONES = {
  brand: "from-[#6b1450] to-[#4c0d36] text-white shadow-[#4c0d36]/30",
  amber: "from-amber-400 to-orange-500 text-white shadow-orange-500/30",
  danger: "from-rose-500 to-red-600 text-white shadow-red-600/30",
  violet: "from-violet-500 to-indigo-600 text-white shadow-indigo-600/30",
} as const;

function ToolBtn({
  children,
  onClick,
  icon,
  tone,
  active = true,
}: {
  children: React.ReactNode;
  onClick: () => void;
  icon: React.ReactNode;
  tone: keyof typeof TONES;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition active:scale-[0.97] ${
        active
          ? `bg-gradient-to-b shadow-md ${TONES[tone]} hover:brightness-110`
          : "border border-border bg-background text-foreground hover:bg-muted"
      }`}
    >
      <span className={`flex h-6 w-6 items-center justify-center rounded-md ${active ? "bg-white/20" : "bg-muted"}`}>{icon}</span>
      {children}
    </button>
  );
}

function DBtn({ onDown, onUp, icon }: { onDown: () => void; onUp: () => void; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerLeave={onUp}
      className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card active:bg-muted"
    >
      {icon}
    </button>
  );
}

function Swatches({ colors, value, onPick }: { colors: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onPick(c)}
          aria-label={c}
          className={`h-7 w-7 rounded-md border ${value === c ? "ring-2 ring-brand ring-offset-1" : "border-border"}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

function LookEditor({ look, name, onName, onChange }: { look: Look; name: string; onName: (n: string) => void; onChange: (p: Partial<Look>) => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label className="space-y-1.5 text-xs">
        <span className="font-medium">Nome exibido</span>
        <input value={name} onChange={(e) => onName(e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm" />
      </label>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Penteado</span>
        <div className="flex flex-wrap gap-1.5">
          {HAIR_STYLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange({ hairStyle: s })}
              className={`rounded-md px-2.5 py-1 capitalize ${look.hairStyle === s ? "bg-brand text-white" : "bg-muted"}`}
            >
              {s}
            </button>
          ))}
          <button type="button" onClick={() => onChange({ glasses: !look.glasses })} className={`rounded-md px-2.5 py-1 ${look.glasses ? "bg-brand text-white" : "bg-muted"}`}>
            Óculos
          </button>
        </div>
      </div>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Pele</span>
        <Swatches colors={SKINS} value={look.skin} onPick={(c) => onChange({ skin: c })} />
      </div>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Cabelo</span>
        <Swatches colors={HAIRS} value={look.hair} onPick={(c) => onChange({ hair: c })} />
      </div>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Camisa</span>
        <Swatches colors={CLOTHES} value={look.shirt} onPick={(c) => onChange({ shirt: c })} />
      </div>
      <div className="space-y-1.5 text-xs">
        <span className="font-medium">Calça</span>
        <Swatches colors={CLOTHES} value={look.pants} onPick={(c) => onChange({ pants: c })} />
      </div>
    </div>
  );
}
