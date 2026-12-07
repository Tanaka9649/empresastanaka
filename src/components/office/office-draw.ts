/* Desenho em pixel art (sem imagens externas): piso, móveis e personagens */
import { CHARACTERS, COLS, COPA, LOUNGE, MEETING_ROOM, ROOMS, ROWS, TILE, inRect, type Look, type Tile } from "./office-data";

type Ctx = CanvasRenderingContext2D;
const px = (ctx: Ctx, c: string, x: number, y: number, w = 1, h = 1) => {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
};

type Area = "lounge" | "meet" | "office" | "room" | "hall";
function areaOf(x: number, y: number): Area {
  const p = { x, y };
  if (inRect(p, LOUNGE)) return "lounge";
  if (inRect(p, MEETING_ROOM)) return "meet";
  if (inRect(p, COPA)) return "lounge"; // copa em madeira
  if (inRect(p, ROOMS[0])) return "office";
  if (ROOMS.some((r) => inRect(p, r))) return "room";
  return "hall";
}

/** Tapetes azul-marinho sob as mesas das salas (estilo do escritório de referência) */
const RUGS = CHARACTERS.filter((c) => !c.wanderer && !c.fixed).map((c) => ({ x1: c.desk.x - 2, y1: c.desk.y, x2: c.desk.x + 1, y2: c.desk.y + 1 }));
function rugAt(x: number, y: number) {
  return RUGS.find((r) => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2);
}

const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

/** Piso: madeira quente nas salas, mármore escuro no corredor, porcelanato cinza na reunião */
function drawFloor(ctx: Ctx, a: Area, x: number, y: number) {
  const X = x * TILE;
  const Y = y * TILE;
  if (a === "hall") {
    // mármore escuro com veios claros
    const h = hash(x, y);
    px(ctx, h % 3 ? "#3d4047" : "#43464e", X, Y, TILE, TILE);
    px(ctx, "#4b4f57", X + (h % 7), Y + ((h >> 3) % 9), 6, 1);
    px(ctx, "#565a63", X + ((h >> 5) % 9), Y + ((h >> 8) % 12) + 2, 1, 4);
    px(ctx, "#2f3238", X, Y + TILE - 1, TILE, 1);
    px(ctx, "#2f3238", X + TILE - 1, Y, 1, TILE);
    return;
  }
  if (a === "meet") {
    // porcelanato cinza-claro em placas grandes
    px(ctx, "#a9adb3", X, Y, TILE, TILE);
    px(ctx, "#b3b7bd", X + 1, Y + 1, TILE - 2, TILE - 2);
    if ((x + y) % 2) px(ctx, "#bdc1c6", X + 3, Y + 3, 4, 1);
    return;
  }
  // madeira (salas, copa e lounge)
  const pal =
    a === "office"
      ? ["#b46f3a", "#a5632f", "#8e5226"]
      : a === "lounge"
        ? ["#c98b52", "#ba7c45", "#a66b38"]
        : ["#c27a40", "#b26d36", "#975a2a"];
  for (let r = 0; r < 4; r++) {
    px(ctx, r % 2 ? pal[1] : pal[0], X, Y + r * 4, TILE, 4);
    px(ctx, pal[2], X, Y + r * 4 + 3, TILE, 1);
    const seam = ((x * 7 + y * 3 + r * 5) % 4) * 4;
    px(ctx, pal[2], X + seam, Y + r * 4, 1, 3);
    if ((hash(x, y + r) & 7) === 0) px(ctx, "rgba(255,255,255,0.12)", X + 2, Y + r * 4 + 1, 5, 1);
  }
  // tapete
  const rug = rugAt(x, y);
  if (rug) {
    const edge = x === rug.x1 || x === rug.x2 || y === rug.y1 || y === rug.y2;
    px(ctx, "#1f2f4f", X, Y, TILE, TILE);
    if (edge) {
      px(ctx, "#c9b48a", X + (x === rug.x1 ? 2 : 0), Y + (y === rug.y1 ? 2 : 0), TILE - (x === rug.x1 || x === rug.x2 ? 2 : 0), 1);
      px(ctx, "#2a3d63", X + 3, Y + 3, TILE - 6, TILE - 6);
    } else {
      px(ctx, "#22355a", X, Y, TILE, TILE);
      if ((x + y) % 2) px(ctx, "#3a5283", X + 7, Y + 7, 2, 2);
    }
  }
}

export function drawMap(ctx: Ctx, map: Tile[][], now = 0) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = map[y][x];
      const X = x * TILE;
      const Y = y * TILE;
      if (t !== "wall") drawFloor(ctx, areaOf(x, y), x, y);
      // sombra projetada pela parede de cima
      if (t !== "wall") {
        // oclusão de ambiente: sombra projetada pelas paredes (dá volume/3D)
        if (map[y - 1]?.[x] === "wall") {
          px(ctx, "rgba(0,0,0,0.32)", X, Y, TILE, 3);
          px(ctx, "rgba(0,0,0,0.16)", X, Y + 3, TILE, 4);
        }
        if (map[y]?.[x - 1] === "wall") {
          px(ctx, "rgba(0,0,0,0.25)", X, Y, 3, TILE);
          px(ctx, "rgba(0,0,0,0.1)", X + 3, Y, 3, TILE);
        }
        if (map[y]?.[x + 1] === "wall") px(ctx, "rgba(0,0,0,0.18)", X + TILE - 2, Y, 2, TILE);
        if (map[y - 1]?.[x - 1] === "wall" && map[y - 1]?.[x] !== "wall") px(ctx, "rgba(0,0,0,0.2)", X, Y, 5, 5);
      }
      // cadeiras pretas em volta da mesa de reunião
      if (t === "meet" || t === "floor") {
        const nb = (dx: number, dy: number) => map[y + dy]?.[x + dx] === "table";
        if (areaOf(x, y) === "meet" && (nb(0, 1) || nb(0, -1) || nb(1, 0) || nb(-1, 0))) {
          px(ctx, "rgba(0,0,0,0.2)", X + 3, Y + 13, 10, 2);
          px(ctx, "#1f2229", X + 3, Y + 4, 10, 9);
          px(ctx, "#2f343d", X + 4, Y + 5, 8, 6);
        }
      }
      switch (t) {
        case "wall": {
          const below = map[y + 1]?.[x];
          const front = below && below !== "wall" && below !== "board"; // face visível
          const inside = front ? areaOf(x, y + 1) : "hall";
          px(ctx, "#1d2026", X, Y, TILE, TILE); // topo escuro e grosso
          px(ctx, "#2a2e36", X + 1, Y + 1, TILE - 2, front ? 4 : TILE - 2);
          px(ctx, "#3a3f4a", X + 1, Y + 1, TILE - 2, 1); // aresta iluminada
          if (map[y]?.[x + 1] !== "wall") px(ctx, "#121418", X + TILE - 1, Y, 1, TILE);
          if (front) {
            const wood = inside === "office" || inside === "room" || inside === "lounge";
            const face = wood ? "#7a4a28" : inside === "meet" ? "#8b8f96" : "#4a4e57";
            px(ctx, "#e6dfd3", X, Y + 5, TILE, 1); // friso claro
            px(ctx, face, X, Y + 6, TILE, 8);
            if (wood) for (let i = 0; i < TILE; i += 4) px(ctx, "#6a3f21", X + i, Y + 6, 1, 8);
            px(ctx, "#2b1a10", X, Y + 14, TILE, 2); // rodapé
            const h = hash(x, y) % 9;
            if (wood && h === 1) {
              // quadro
              px(ctx, "#d4a63a", X + 2, Y + 6, 12, 7);
              px(ctx, "#2b3a67", X + 3, Y + 7, 10, 5);
              px(ctx, "#f59e0b", X + 4, Y + 10, 6, 1);
            } else if (wood && h === 4) {
              // estante
              px(ctx, "#4a2c17", X + 1, Y + 5, 14, 10);
              for (let r = 0; r < 2; r++)
                for (let b = 0; b < 6; b++) px(ctx, ["#b91c1c", "#1d4ed8", "#15803d", "#ca8a04", "#7c3aed", "#e5e7eb"][(b + r + x) % 6], X + 2 + b * 2, Y + 6 + r * 4, 2, 3);
            } else if (!wood && inside === "hall" && h === 2) {
              // tela de dados no corredor
              px(ctx, "#111827", X + 2, Y + 6, 12, 7);
              px(ctx, "#22d3ee", X + 3, Y + 9, 2, 3);
              px(ctx, "#a3e635", X + 6, Y + 8, 2, 4);
              px(ctx, "#f472b6", X + 9, Y + 10, 2, 2);
            }
          }
          break;
        }
        case "door":
          px(ctx, "#7a5536", X + 1, Y, TILE - 2, TILE);
          px(ctx, "#9b6f49", X + 3, Y + 2, TILE - 6, TILE - 4);
          px(ctx, "#f2c94c", X + TILE - 5, Y + 8, 2, 2);
          break;
        case "desk":
          px(ctx, "rgba(0,0,0,0.15)", X + 1, Y + 14, TILE - 1, 2);
          px(ctx, "#5b3a22", X, Y + 4, TILE, 10);
          px(ctx, "#7a4f2e", X, Y + 4, TILE, 4);
          px(ctx, "#3b2414", X, Y + 13, TILE, 1);
          px(ctx, "#4e3019", X + 1, Y + 13, 2, 2);
          px(ctx, "#4e3019", X + TILE - 3, Y + 13, 2, 2);
          if ((x + y) % 2 === 0) {
            px(ctx, "#111827", X + 3, Y - 1, 10, 7);
            px(ctx, "#38bdf8", X + 4, Y, 8, 5);
            px(ctx, "#0ea5e9", X + 4, Y + 3, 8, 1);
            px(ctx, "#374151", X + 7, Y + 6, 2, 1);
          } else {
            px(ctx, "#f3f4f6", X + 4, Y + 5, 6, 2); // papéis
            px(ctx, "#a16207", X + 11, Y + 3, 2, 3); // caneca
          }
          break;
        case "table":
          {
            const t = map[y - 1]?.[x] !== "table", b = map[y + 1]?.[x] !== "table";
            const l = map[y][x - 1] !== "table", r = map[y][x + 1] !== "table";
            px(ctx, "#1a2540", X + (l ? 1 : 0), Y + (t ? 1 : 0), TILE - (l ? 1 : 0) - (r ? 1 : 0), TILE - (t ? 1 : 0) - (b ? 1 : 0));
            px(ctx, "#24345a", X + (l ? 2 : 0), Y + (t ? 2 : 0), TILE - (l ? 2 : 0) - (r ? 2 : 0), TILE - (t ? 2 : 0) - (b ? 3 : 0));
            if (t) px(ctx, "#c9b48a", X + (l ? 3 : 0), Y + 1, TILE - (l ? 3 : 0) - (r ? 3 : 0), 1);
            if (b) px(ctx, "rgba(0,0,0,0.25)", X, Y + TILE - 1, TILE, 1);
          }
          if ((x + y) % 3 === 0) px(ctx, "#f3f4f6", X + 4, Y + 5, 7, 5);
          break;
        case "plant":
          px(ctx, "rgba(0,0,0,0.15)", X + 3, Y + 13, 10, 2);
          px(ctx, "#2a2a2e", X + 4, Y + 10, 8, 5);
          px(ctx, "#3f3f46", X + 4, Y + 10, 8, 1);
          px(ctx, "#1f6b2c", X + 1, Y + 3, 14, 8);
          px(ctx, "#2f8f3e", X + 3, Y + 0, 10, 8);
          px(ctx, "#4caf50", X + 5, Y + 1, 3, 3);
          px(ctx, "#4caf50", X + 10, Y + 4, 3, 2);
          px(ctx, "#145222", X + 2, Y + 8, 3, 2);
          break;
        case "sofa":
        case "sofaseat": {
          const lounge = areaOf(x, y) === "lounge";
          const c1 = lounge ? "#1e2a47" : "#273454";
          const c2 = lounge ? "#2c3d66" : "#34466f";
          px(ctx, "rgba(0,0,0,0.15)", X, Y + 14, TILE, 2);
          px(ctx, c1, X, Y + 2, TILE, 13);
          px(ctx, c2, X, Y + 7, TILE, 6);
          px(ctx, "rgba(255,255,255,0.15)", X + 1, Y + 8, TILE - 2, 1);
          break;
        }
        case "board":
          px(ctx, "#5d5069", X, Y, TILE, 6);
          px(ctx, "#e9e1d6", X, Y + 6, TILE, 10);
          px(ctx, "#ffffff", X + 1, Y + 4, TILE - 2, 10);
          px(ctx, "#ef4444", X + 3, Y + 7, 5, 1);
          px(ctx, "#3b82f6", X + 3, Y + 10, 8, 1);
          px(ctx, "#22c55e", X + 9, Y + 7, 3, 2);
          break;
        case "tv": {
          const left = map[y][x - 1] !== "tv";
          const right = map[y][x + 1] !== "tv";
          px(ctx, "#0b0f19", X, Y + 1, TILE, 11);
          const sx = X + (left ? 2 : 0);
          const sw = TILE - (left ? 2 : 0) - (right ? 2 : 0);
          px(ctx, "#1e1b4b", sx, Y + 3, sw, 7);
          px(ctx, "#f472b6", sx, Y + 3, sw, 2);
          for (let i = 0; i < 4; i++) px(ctx, "#312e81", X + i * 4 + 1, Y + 6 - (i % 2), 3, 4 + (i % 2));
          const carX = ((now / 40) % (TILE * 3)) - TILE;
          const cx = X + carX - (x - 23) * TILE;
          if (cx > X - 4 && cx < X + TILE) px(ctx, "#facc15", Math.max(X, cx), Y + 8, 4, 2);
          if (left) {
            px(ctx, "#1f2937", X + 5, Y + 13, 8, 2);
            px(ctx, "#22d3ee", X + 6, Y + 13, 1, 1);
          }
          break;
        }
        case "pingpong": {
          const top = map[y - 1]?.[x] !== "pingpong";
          px(ctx, "rgba(0,0,0,0.15)", X + 2, Y + TILE - 1, TILE - 3, 1);
          px(ctx, "#166534", X + 1, Y + (top ? 3 : 0), TILE - 2, TILE - (top ? 3 : 3));
          px(ctx, "#f8fafc", X + 7, Y + (top ? 3 : 0), 1, TILE - 3);
          if (!top) px(ctx, "#f8fafc", X, Y, TILE, 1);
          break;
        }
        case "reception":
          px(ctx, "rgba(0,0,0,0.15)", X, Y + 14, TILE, 2);
          px(ctx, "#1f1f23", X, Y + 3, TILE, 12);
          px(ctx, "#3f3f46", X, Y + 3, TILE, 3);
          px(ctx, "#d4af37", X, Y + 12, TILE, 1);
          break;
        case "coffee":
          px(ctx, "#9ca3af", X, Y + 6, TILE, 9);
          px(ctx, "#111827", X + 3, Y + 1, 10, 7);
          px(ctx, "#ef4444", X + 5, Y + 3, 2, 2);
          px(ctx, "#f8fafc", X + 8, Y + 10, 3, 3);
          break;
      }
    }
  }
}

export type Dir = "down" | "up" | "left" | "right";

/** Escurece/clareia uma cor hex */
function tone(hex: string, amt: number) {
  const m = hex.replace("#", "");
  if (m.length !== 6) return hex;
  const c = [0, 2, 4].map((k) => parseInt(m.slice(k, k + 2), 16));
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return "#" + c.map((v) => f(v).toString(16).padStart(2, "0")).join("");
}

/** Personagem estilo chibi (cabeça grande, contorno escuro, sombreado). Pés na base do tile. */
export function drawChar(ctx: Ctx, look: Look, x: number, y: number, dir: Dir, frame: number, bob = 0, sitting = false) {
  const X = Math.round(x);
  const Y = Math.round(y - 8 + bob + (sitting ? 2 : 0));
  const O = "#1b1420"; // contorno
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(X + 8, Math.round(y) + 15, 6, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  const step = frame % 2 === 1;
  const skinD = tone(look.skin, -0.18);
  const shirtD = tone(look.shirt, -0.28);
  const shirtL = tone(look.shirt, 0.18);
  const pantsD = tone(look.pants, -0.3);
  const hairL = tone(look.hair, 0.28);
  const hairD = tone(look.hair, -0.25);

  // pernas e sapatos
  if (sitting) {
    px(ctx, O, X + 3, Y + 19, 10, 3);
    px(ctx, look.pants, X + 4, Y + 19, 8, 2);
    px(ctx, "#111", X + 4, Y + 21, 3, 1);
    px(ctx, "#111", X + 9, Y + 21, 3, 1);
  } else {
    const l = step ? 1 : 0;
    px(ctx, O, X + 4, Y + 18, 8, 5);
    px(ctx, look.pants, X + 5, Y + 18, 3, 3 + (1 - l));
    px(ctx, pantsD, X + 8, Y + 18, 3, 3 + l);
    px(ctx, "#121015", X + 4, Y + 21 + (1 - l) - 1 + 1, 4, 1);
    px(ctx, "#121015", X + 8, Y + 21 + l, 4, 1);
  }
  // tronco
  px(ctx, O, X + 2, Y + 12, 12, 8);
  px(ctx, look.shirt, X + 3, Y + 12, 10, 7);
  px(ctx, shirtL, X + 3, Y + 12, 10, 1);
  px(ctx, shirtD, X + 3, Y + 17, 10, 2);
  if (dir === "down") {
    px(ctx, "#f4f1ea", X + 7, Y + 12, 2, 2); // gola
    px(ctx, shirtD, X + 8, Y + 14, 1, 3);
  }
  // braços
  const a = step ? 1 : 0;
  if (dir !== "left") {
    px(ctx, O, X + 13, Y + 12 + a, 2, 6);
    px(ctx, shirtD, X + 13, Y + 12 + a, 1, 4);
    px(ctx, look.skin, X + 13, Y + 16 + a, 1, 2);
  }
  if (dir !== "right") {
    px(ctx, O, X + 1, Y + 13 - a, 2, 6);
    px(ctx, shirtD, X + 2, Y + 13 - a, 1, 4);
    px(ctx, look.skin, X + 2, Y + 17 - a, 1, 2);
  }
  // cabeça grande
  px(ctx, O, X + 2, Y + 1, 12, 12);
  px(ctx, O, X + 1, Y + 3, 14, 8);
  px(ctx, look.skin, X + 2, Y + 2, 12, 10);
  px(ctx, skinD, X + 2, Y + 10, 12, 2);
  if (dir === "left") px(ctx, skinD, X + 12, Y + 3, 2, 8);
  if (dir === "right") px(ctx, skinD, X + 2, Y + 3, 2, 8);

  // cabelo
  const h = look.hair;
  const top = () => {
    px(ctx, O, X + 2, Y, 12, 2);
    px(ctx, h, X + 2, Y + 1, 12, 4);
    px(ctx, hairL, X + 4, Y + 1, 5, 1);
    px(ctx, hairD, X + 2, Y + 4, 12, 1);
  };
  const back = (len: number) => px(ctx, h, X + 2, Y + 1, 12, len);
  switch (look.hairStyle) {
    case "careca":
      px(ctx, "rgba(255,255,255,0.35)", X + 5, Y + 2, 4, 1);
      px(ctx, h, X + 1, Y + 5, 2, 4);
      px(ctx, h, X + 13, Y + 5, 2, 4);
      if (dir === "up") px(ctx, h, X + 2, Y + 7, 12, 3);
      break;
    case "curto":
      top();
      px(ctx, h, X + 1, Y + 3, 2, 4);
      px(ctx, h, X + 13, Y + 3, 2, 4);
      if (dir === "up") back(9);
      break;
    case "cacheado":
      px(ctx, O, X + 1, Y - 1, 14, 3);
      px(ctx, h, X + 1, Y, 14, 5);
      for (let k = 0; k < 6; k++) px(ctx, hairL, X + 2 + k * 2, Y + (k % 2), 1, 1);
      px(ctx, h, X, Y + 3, 3, 5);
      px(ctx, h, X + 13, Y + 3, 3, 5);
      if (dir === "up") back(10);
      break;
    case "longo":
      top();
      px(ctx, O, X, Y + 3, 3, 13);
      px(ctx, O, X + 13, Y + 3, 3, 13);
      px(ctx, h, X + 1, Y + 3, 2, 12);
      px(ctx, h, X + 13, Y + 3, 2, 12);
      px(ctx, hairD, X + 1, Y + 13, 2, 2);
      px(ctx, hairD, X + 13, Y + 13, 2, 2);
      if (dir === "up") back(14);
      break;
    case "coque":
      top();
      px(ctx, O, X + 5, Y - 3, 6, 4);
      px(ctx, h, X + 6, Y - 2, 4, 3);
      px(ctx, hairL, X + 7, Y - 2, 1, 1);
      if (dir === "up") back(9);
      break;
    case "rabo":
      top();
      if (dir === "left") px(ctx, h, X + 13, Y + 4, 2, 8);
      else if (dir === "right") px(ctx, h, X + 1, Y + 4, 2, 8);
      else if (dir === "up") {
        back(9);
        px(ctx, h, X + 7, Y + 9, 2, 6);
      }
      break;
  }

  // rosto
  if (dir === "down") {
    px(ctx, "#1a1418", X + 5, Y + 6, 2, 2);
    px(ctx, "#1a1418", X + 9, Y + 6, 2, 2);
    px(ctx, "#ffffff", X + 5, Y + 6, 1, 1);
    px(ctx, "#ffffff", X + 9, Y + 6, 1, 1);
    px(ctx, "rgba(230,110,110,0.45)", X + 3, Y + 8, 2, 1);
    px(ctx, "rgba(230,110,110,0.45)", X + 11, Y + 8, 2, 1);
    px(ctx, tone(look.skin, -0.45), X + 7, Y + 9, 2, 1);
    if (look.glasses) {
      px(ctx, "#111827", X + 4, Y + 5, 4, 1);
      px(ctx, "#111827", X + 8, Y + 5, 4, 1);
      px(ctx, "#111827", X + 4, Y + 8, 4, 1);
      px(ctx, "#111827", X + 8, Y + 8, 4, 1);
      px(ctx, "#111827", X + 4, Y + 5, 1, 4);
      px(ctx, "#111827", X + 11, Y + 5, 1, 4);
    }
  } else if (dir !== "up") {
    const ex = dir === "left" ? X + 4 : X + 10;
    px(ctx, "#1a1418", ex, Y + 6, 2, 2);
    px(ctx, "#ffffff", dir === "left" ? ex : ex + 1, Y + 6, 1, 1);
    px(ctx, "rgba(230,110,110,0.45)", dir === "left" ? X + 4 : X + 10, Y + 9, 2, 1);
    if (look.glasses) {
      px(ctx, "#111827", ex - 1, Y + 5, 4, 1);
      px(ctx, "#111827", ex - 1, Y + 8, 4, 1);
    }
  }
}

/* ---------- Textos em coordenadas de TELA (nítidos e legíveis em qualquer zoom) ---------- */

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTag(ctx: Ctx, text: string, cx: number, y: number, opts: { tone?: "dark" | "brand" | "room"; size?: number } = {}) {
  const size = opts.size ?? 18;
  ctx.font = `600 ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + size;
  const h = size + 10;
  const x = Math.round(cx - w / 2);
  const bg = opts.tone === "brand" ? "rgba(76,13,54,0.95)" : opts.tone === "room" ? "rgba(255,255,255,0.82)" : "rgba(17,24,39,0.82)";
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = opts.tone === "room" ? "#3b3346" : "#ffffff";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(text, cx, y + h / 2 + 1);
  ctx.textAlign = "left";
}

export function drawBubbleS(ctx: Ctx, text: string, cx: number, bottomY: number, viewW: number) {
  const size = 20;
  ctx.font = `500 ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  const maxW = 380;
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 5);
  if (lines.length > 5) shown[4] = shown[4].replace(/.{0,3}$/, "…");
  const lh = size + 6;
  const w = Math.min(maxW, Math.max(...shown.map((l) => ctx.measureText(l).width))) + 28;
  const h = shown.length * lh + 18;
  const x = Math.max(8, Math.min(viewW - w - 8, cx - w / 2));
  const below = bottomY - h - 12 < 8; // sem espaço em cima: mostra o balão embaixo do personagem
  const y = below ? bottomY + 90 : bottomY - h - 12;
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  if (below) {
    ctx.moveTo(cx - 8, y + 1);
    ctx.lineTo(cx + 8, y + 1);
    ctx.lineTo(cx, y - 10);
  } else {
    ctx.moveTo(cx - 8, y + h - 1);
    ctx.lineTo(cx + 8, y + h - 1);
    ctx.lineTo(cx, y + h + 10);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#1f1a24";
  ctx.textBaseline = "top";
  shown.forEach((l, i) => ctx.fillText(l, x + 14, y + 10 + i * lh));
}
