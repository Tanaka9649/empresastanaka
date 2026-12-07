/* Escritório 2D da PIER7: mapa, personagens e aparência padrão */

export const TILE = 16;
export const COLS = 32;
export const ROWS = 20;

export type Tile =
  | "wall"
  | "floor"
  | "office"
  | "room"
  | "meet"
  | "hall"
  | "desk"
  | "table"
  | "plant"
  | "sofa"
  | "board"
  | "door"
  | "lounge"
  | "tv"
  | "pingpong"
  | "reception"
  | "coffee"
  | "sofaseat";
export const SOLID: Tile[] = ["wall", "desk", "table", "plant", "sofa", "board", "tv", "pingpong", "reception", "coffee", "sofaseat"];

export type Look = {
  skin: string;
  hair: string;
  hairStyle: "curto" | "longo" | "coque" | "cacheado" | "careca" | "rabo";
  shirt: string;
  pants: string;
  glasses: boolean;
};

export type CharDef = {
  id: string;
  name: string;
  role: string;
  voice: "m" | "f";
  desk: { x: number; y: number };
  seat: { x: number; y: number };
  look: Look;
  /** Só anda pelo escritório (sem interação e sem reunião) */
  wanderer?: boolean;
  /** Fica parado sempre no mesmo lugar (sentado) */
  fixed?: boolean;
};

export const SKINS = ["#f6d5b8", "#e8b98f", "#c98e5f", "#a36a3e", "#6e4426"];
export const HAIRS = ["#1f1a17", "#4a2f1d", "#8a5a2b", "#c9a15b", "#b5462c", "#d9d4cc"];
export const CLOTHES = ["#1e3a8a", "#0f766e", "#7c2d12", "#4c0d36", "#111827", "#f8fafc", "#a16207", "#be185d", "#475569", "#15803d"];
export const HAIR_STYLES: Look["hairStyle"][] = ["curto", "longo", "coque", "cacheado", "rabo", "careca"];

export const PLAYER_ID = "tanaka";

export type Room = { id: string; label: string; x1: number; y1: number; x2: number; y2: number; door: { x: number; y: number } };
export const ROOMS: Room[] = [
  { id: "tanaka", label: "Sala do Tanaka", x1: 1, y1: 1, x2: 4, y2: 4, door: { x: 2, y: 5 } },
  { id: "ceo", label: "Sala do Bruno", x1: 6, y1: 1, x2: 9, y2: 4, door: { x: 7, y: 5 } },
  { id: "trafego", label: "Sala do Eric", x1: 11, y1: 1, x2: 14, y2: 4, door: { x: 12, y: 5 } },
  { id: "criativo", label: "Sala do Luiz", x1: 16, y1: 1, x2: 19, y2: 4, door: { x: 17, y: 5 } },
  { id: "social", label: "Sala do Anderson", x1: 21, y1: 1, x2: 24, y2: 4, door: { x: 22, y: 5 } },
  { id: "sdr", label: "Sala da Isabela", x1: 26, y1: 1, x2: 30, y2: 4, door: { x: 27, y: 5 } },
  { id: "agenda", label: "Sala da Letícia", x1: 1, y1: 9, x2: 5, y2: 12, door: { x: 6, y: 10 } },
];

export const CHARACTERS: CharDef[] = [
  {
    id: PLAYER_ID,
    name: "Tanaka",
    role: "Você",
    voice: "m",
    desk: { x: 3, y: 3 },
    seat: { x: 28, y: 10 },
    look: { skin: SKINS[1], hair: HAIRS[0], hairStyle: "curto", shirt: CLOTHES[4], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "ceo",
    name: "Bruno",
    role: "CEO",
    voice: "m",
    desk: { x: 8, y: 3 },
    seat: { x: 22, y: 10 },
    look: { skin: SKINS[2], hair: HAIRS[0], hairStyle: "curto", shirt: CLOTHES[0], pants: CLOTHES[4], glasses: true },
  },
  {
    id: "trafego",
    name: "Eric",
    role: "Tráfego",
    voice: "m",
    desk: { x: 13, y: 3 },
    seat: { x: 24, y: 9 },
    look: { skin: SKINS[0], hair: HAIRS[2], hairStyle: "curto", shirt: CLOTHES[1], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "criativo",
    name: "Luiz",
    role: "Criativo",
    voice: "m",
    desk: { x: 18, y: 3 },
    seat: { x: 26, y: 9 },
    look: { skin: SKINS[3], hair: HAIRS[0], hairStyle: "cacheado", shirt: CLOTHES[2], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "social",
    name: "Anderson",
    role: "Social",
    voice: "m",
    desk: { x: 23, y: 3 },
    seat: { x: 22, y: 11 },
    look: { skin: SKINS[1], hair: HAIRS[1], hairStyle: "curto", shirt: CLOTHES[9], pants: CLOTHES[4], glasses: true },
  },
  {
    id: "sdr",
    name: "Isabela",
    role: "SDR",
    voice: "f",
    desk: { x: 28, y: 3 },
    seat: { x: 24, y: 12 },
    look: { skin: SKINS[2], hair: HAIRS[1], hairStyle: "longo", shirt: CLOTHES[7], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "agenda",
    name: "Letícia",
    role: "Agenda",
    voice: "f",
    desk: { x: 3, y: 11 },
    seat: { x: 26, y: 12 },
    look: { skin: SKINS[0], hair: HAIRS[3], hairStyle: "rabo", shirt: CLOTHES[3], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "dayane",
    name: "Dayane",
    role: "",
    voice: "f",
    desk: { x: 12, y: 7 },
    seat: { x: 12, y: 7 },
    wanderer: true,
    look: { skin: SKINS[1], hair: HAIRS[0], hairStyle: "longo", shirt: CLOTHES[4], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "sembotina",
    name: "Sem Botina",
    role: "",
    voice: "m",
    desk: { x: 13, y: 9 },
    seat: { x: 13, y: 9 },
    fixed: true,
    look: { skin: SKINS[1], hair: HAIRS[5], hairStyle: "careca", shirt: "#8b6b4a", pants: "#3f3f46", glasses: true },
  },
];

export const MEETING_ROOM = { x1: 20, y1: 9, x2: 30, y2: 12 };
export const LOUNGE = { x1: 20, y1: 14, x2: 30, y2: 18 };
export const COPA = { x1: 1, y1: 14, x2: 6, y2: 18 };
export type LoungeSpot = { x: number; y: number; dir: "up" | "down" | "left" | "right"; act: "tv" | "ping" };
export const LOUNGE_SPOTS: LoungeSpot[] = [
  { x: 23, y: 17, dir: "up", act: "tv" },
  { x: 24, y: 17, dir: "up", act: "tv" },
  { x: 25, y: 17, dir: "up", act: "tv" },
  { x: 29, y: 14, dir: "down", act: "ping" },
  { x: 29, y: 17, dir: "up", act: "ping" },
];
/** Logo no piso da recepção (em tiles) */
export const LOGO_RUG = { x: 10, y: 11, size: 4 };
/** Áreas comuns por onde a Dayane circula */
export const WANDER_AREAS = [
  { x1: 1, y1: 6, x2: 30, y2: 7 },
  { x1: 8, y1: 10, x2: 17, y2: 17 },
  { x1: 2, y1: 15, x2: 5, y2: 17 },
];

export function buildMap(): Tile[][] {
  const m: Tile[][] = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => "floor" as Tile));
  const set = (x: number, y: number, t: Tile) => {
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) m[y][x] = t;
  };
  const fill = (x1: number, y1: number, x2: number, y2: number, t: Tile) => {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) set(x, y, t);
  };
  fill(0, 0, COLS - 1, 0, "wall");
  fill(0, ROWS - 1, COLS - 1, ROWS - 1, "wall");
  fill(0, 0, 0, ROWS - 1, "wall");
  fill(COLS - 1, 0, COLS - 1, ROWS - 1, "wall");

  // Corredor, recepção e copa
  fill(1, 6, 30, 7, "hall");
  fill(7, 8, 18, 18, "hall");
  fill(1, 14, 6, 18, "hall");

  // Salas individuais (uma por agente)
  for (const r of ROOMS) fill(r.x1, r.y1, r.x2, r.y2, r.id === "tanaka" ? "office" : "room");
  fill(0, 5, COLS - 1, 5, "wall");
  for (const x of [5, 10, 15, 20, 25]) fill(x, 0, x, 5, "wall");
  fill(0, 8, 6, 8, "wall");
  fill(0, 13, 6, 13, "wall");
  fill(6, 8, 6, 13, "wall");
  for (const r of ROOMS) set(r.door.x, r.door.y, "door");

  for (const c of CHARACTERS) {
    if (c.wanderer || c.fixed) continue;
    set(c.desk.x, c.desk.y - 1, "desk");
    set(c.desk.x - 1, c.desk.y - 1, "desk");
  }
  for (const r of ROOMS) {
    set(r.x1, r.y1, "plant");
    set(r.x2, r.y1, "plant");
  }
  set(2, 0, "board");
  set(3, 0, "board");

  // Copa
  set(1, 14, "coffee");
  set(2, 14, "coffee");
  set(6, 18, "plant");

  // Recepção: sofá de espera (o Sem Botina fica sentado no meio)
  set(12, 9, "sofa");
  set(14, 9, "sofa");
  set(13, 9, "sofaseat");
  fill(10, 17, 13, 17, "reception");
  set(7, 9, "plant");
  set(18, 9, "plant");
  set(7, 18, "plant");
  set(18, 18, "plant");

  // Sala de reunião
  fill(19, 8, 19, 13, "wall");
  fill(19, 8, COLS - 1, 8, "wall");
  fill(19, 13, COLS - 1, 13, "wall");
  fill(20, 9, 30, 12, "meet");
  set(19, 10, "door");
  fill(23, 10, 27, 11, "table");
  set(30, 12, "plant");

  // Sala de descanso
  fill(19, 13, 19, ROWS - 1, "wall");
  fill(20, 14, 30, 18, "lounge");
  set(19, 16, "door");
  set(23, 14, "tv");
  set(24, 14, "tv");
  set(25, 14, "tv");
  fill(22, 18, 26, 18, "sofa");
  set(29, 15, "pingpong");
  set(29, 16, "pingpong");
  set(20, 18, "plant");
  set(30, 18, "plant");

  return m;
}

export const inRect = (p: { x: number; y: number }, r: { x1: number; y1: number; x2: number; y2: number }) =>
  p.x >= r.x1 && p.x <= r.x2 && p.y >= r.y1 && p.y <= r.y2;
