/* Escritório 2D da PIER7: mapa, personagens e aparência padrão */

export const TILE = 16;
export const COLS = 44;
export const ROWS = 30;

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
  { id: "tanaka", label: "Sala do Tanaka", x1: 1, y1: 1, x2: 8, y2: 6, door: { x: 5, y: 7 } },
  { id: "ceo", label: "Sala do Bruno", x1: 10, y1: 1, x2: 15, y2: 6, door: { x: 13, y: 7 } },
  { id: "trafego", label: "Sala do Eric", x1: 17, y1: 1, x2: 22, y2: 6, door: { x: 20, y: 7 } },
  { id: "criativo", label: "Sala do Luiz", x1: 24, y1: 1, x2: 29, y2: 6, door: { x: 27, y: 7 } },
  { id: "social", label: "Sala do Anderson", x1: 31, y1: 1, x2: 36, y2: 6, door: { x: 34, y: 7 } },
  { id: "sdr", label: "Sala da Isabela", x1: 38, y1: 1, x2: 42, y2: 6, door: { x: 40, y: 7 } },
  { id: "agenda", label: "Sala da Letícia", x1: 1, y1: 12, x2: 8, y2: 18, door: { x: 9, y: 15 } },
];

export const CHARACTERS: CharDef[] = [
  {
    id: PLAYER_ID,
    name: "Tanaka",
    role: "Você",
    voice: "m",
    desk: { x: 5, y: 3 },
    seat: { x: 37, y: 19 },
    look: { skin: SKINS[1], hair: HAIRS[0], hairStyle: "curto", shirt: CLOTHES[4], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "ceo",
    name: "Bruno",
    role: "CEO",
    voice: "m",
    desk: { x: 13, y: 3 },
    seat: { x: 36, y: 13 },
    look: { skin: SKINS[2], hair: HAIRS[0], hairStyle: "curto", shirt: CLOTHES[0], pants: CLOTHES[4], glasses: true },
  },
  {
    id: "trafego",
    name: "Eric",
    role: "Tráfego",
    voice: "m",
    desk: { x: 20, y: 3 },
    seat: { x: 33, y: 14 },
    look: { skin: SKINS[0], hair: HAIRS[2], hairStyle: "curto", shirt: CLOTHES[1], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "criativo",
    name: "Luiz",
    role: "Criativo",
    voice: "m",
    desk: { x: 27, y: 3 },
    seat: { x: 33, y: 16 },
    look: { skin: SKINS[3], hair: HAIRS[0], hairStyle: "cacheado", shirt: CLOTHES[2], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "social",
    name: "Anderson",
    role: "Social",
    voice: "m",
    desk: { x: 34, y: 3 },
    seat: { x: 40, y: 14 },
    look: { skin: SKINS[1], hair: HAIRS[1], hairStyle: "curto", shirt: CLOTHES[9], pants: CLOTHES[4], glasses: true },
  },
  {
    id: "sdr",
    name: "Isabela",
    role: "SDR",
    voice: "f",
    desk: { x: 40, y: 3 },
    seat: { x: 40, y: 16 },
    look: { skin: SKINS[2], hair: HAIRS[1], hairStyle: "longo", shirt: CLOTHES[7], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "agenda",
    name: "Letícia",
    role: "Agenda",
    voice: "f",
    desk: { x: 5, y: 14 },
    seat: { x: 33, y: 18 },
    look: { skin: SKINS[0], hair: HAIRS[3], hairStyle: "rabo", shirt: CLOTHES[3], pants: CLOTHES[8], glasses: false },
  },
  {
    id: "dayane",
    name: "Dayane",
    role: "",
    voice: "f",
    desk: { x: 21, y: 9 },
    seat: { x: 21, y: 9 },
    wanderer: true,
    look: { skin: SKINS[1], hair: HAIRS[0], hairStyle: "longo", shirt: CLOTHES[4], pants: CLOTHES[4], glasses: false },
  },
  {
    id: "sembotina",
    name: "Sem Botina",
    role: "",
    voice: "m",
    desk: { x: 25, y: 12 },
    seat: { x: 25, y: 12 },
    fixed: true,
    look: { skin: SKINS[1], hair: HAIRS[5], hairStyle: "careca", shirt: "#8b6b4a", pants: "#3f3f46", glasses: true },
  },
];

export const MEETING_ROOM = { x1: 31, y1: 12, x2: 42, y2: 20 };
export const LOUNGE = { x1: 31, y1: 22, x2: 42, y2: 28 };
export type LoungeSpot = { x: number; y: number; dir: "up" | "down" | "left" | "right"; act: "tv" | "ping" };
export const LOUNGE_SPOTS: LoungeSpot[] = [
  { x: 35, y: 26, dir: "up", act: "tv" },
  { x: 36, y: 26, dir: "up", act: "tv" },
  { x: 37, y: 26, dir: "up", act: "tv" },
  { x: 41, y: 23, dir: "down", act: "ping" },
  { x: 41, y: 26, dir: "up", act: "ping" },
];
/** Logo no piso da recepção (em tiles) */
export const LOGO_RUG = { x: 16, y: 13, size: 7 };
/** Áreas comuns por onde a Dayane circula */
export const WANDER_AREAS = [
  { x1: 1, y1: 8, x2: 42, y2: 10 },
  { x1: 11, y1: 12, x2: 28, y2: 27 },
  { x1: 2, y1: 21, x2: 8, y2: 27 },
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
  fill(1, 8, 42, 10, "hall");
  fill(10, 11, 29, 28, "hall");
  fill(1, 20, 9, 28, "hall");

  // Salas individuais
  for (const r of ROOMS) fill(r.x1, r.y1, r.x2, r.y2, r.id === "tanaka" ? "office" : "room");
  fill(0, 7, COLS - 1, 7, "wall");
  for (const x of [9, 16, 23, 30, 37]) fill(x, 0, x, 7, "wall");
  fill(0, 11, 9, 11, "wall");
  fill(0, 19, 9, 19, "wall");
  fill(9, 11, 9, 19, "wall");
  for (const r of ROOMS) set(r.door.x, r.door.y, "door");

  for (const c of CHARACTERS) {
    if (c.wanderer || c.fixed) continue;
    set(c.desk.x, c.desk.y - 1, "desk");
    set(c.desk.x - 1, c.desk.y - 1, "desk");
  }
  for (const r of ROOMS) {
    set(r.x1, r.y1, "plant");
    set(r.x2, r.y2, "plant");
  }
  set(1, 6, "sofa");
  set(2, 6, "sofa");
  set(4, 0, "board");
  set(5, 0, "board");

  // Copa
  set(1, 20, "coffee");
  set(2, 20, "coffee");
  set(8, 28, "plant");

  // Recepção: sofá de espera (o Sem Botina fica sentado no meio)
  set(24, 12, "sofa");
  set(26, 12, "sofa");
  set(25, 12, "sofaseat");
  fill(12, 24, 16, 24, "reception");
  set(10, 11, "plant");
  set(29, 11, "plant");
  set(10, 28, "plant");
  set(29, 28, "plant");

  // Sala de reunião
  fill(30, 11, 30, 21, "wall");
  fill(30, 11, COLS - 1, 11, "wall");
  fill(30, 21, COLS - 1, 21, "wall");
  fill(31, 12, 42, 20, "meet");
  set(30, 16, "door");
  fill(34, 14, 39, 18, "table");
  set(31, 12, "plant");
  set(42, 20, "plant");

  // Sala de descanso
  fill(30, 22, 30, ROWS - 1, "wall");
  fill(31, 22, 42, 28, "lounge");
  set(30, 25, "door");
  set(35, 22, "tv");
  set(36, 22, "tv");
  set(37, 22, "tv");
  fill(34, 28, 38, 28, "sofa");
  set(41, 24, "pingpong");
  set(41, 25, "pingpong");
  set(31, 28, "plant");
  set(42, 28, "plant");

  return m;
}

export const inRect = (p: { x: number; y: number }, r: { x1: number; y1: number; x2: number; y2: number }) =>
  p.x >= r.x1 && p.x <= r.x2 && p.y >= r.y1 && p.y <= r.y2;
