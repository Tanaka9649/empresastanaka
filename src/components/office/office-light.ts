/* Iluminação cinematográfica: escuridão ambiente com focos de luz, brilhos aditivos,
   feixes de janela com poeira, gradação de cor teal/laranja. Tudo em coordenadas do mundo. */
import { CHARACTERS, COLS, ROOMS, ROWS, TILE } from "./office-data";

type Ctx = CanvasRenderingContext2D;
type Light = { x: number; y: number; r: number; color: string; power: number; flicker?: number };

const T = TILE;
const L = (x: number, y: number, r: number, color: string, power = 1, flicker = 0): Light => ({ x: x * T, y: y * T, r: r * T, color, power, flicker });

const WARM = "255,196,120";
const COOL = "190,220,255";
const CYAN = "80,220,255";
const PINK = "255,90,200";
const GOLD = "255,210,90";

function buildLights(): Light[] {
  const ls: Light[] = [];
  for (const r of ROOMS) ls.push(L((r.x1 + r.x2 + 1) / 2, (r.y1 + r.y2 + 1) / 2 - 0.3, 3.4, WARM, 0.95));
  for (const c of CHARACTERS) if (!c.wanderer && !c.fixed) ls.push(L(c.desk.x, c.desk.y - 0.6, 1.6, CYAN, 0.8, 0.05));
  for (let x = 3; x <= 29; x += 5) ls.push(L(x + 0.5, 7, 2.6, WARM, 0.75));
  for (const x of [9.5, 13, 16.5]) for (const y of [10.5, 14.5]) ls.push(L(x, y, 3, WARM, 0.7));
  ls.push(L(12, 13, 3.2, "255,240,220", 0.9)); // foco no logo
  ls.push(L(11.5, 17.3, 2.4, GOLD, 0.9)); // balcão da recepção
  ls.push(L(13.5, 9.6, 2, WARM, 0.8)); // abajur do Sem Botina
  ls.push(L(24, 10.8, 3.4, COOL, 1)); // reunião
  ls.push(L(27, 10.8, 3.4, COOL, 1));
  ls.push(L(24, 15, 3.2, PINK, 1, 0.25)); // TV do lounge
  ls.push(L(21, 17.5, 2.2, WARM, 0.8));
  ls.push(L(28.5, 16, 2.4, WARM, 0.8)); // ping-pong
  ls.push(L(3.5, 16, 3.4, WARM, 0.9)); // copa
  ls.push(L(1.8, 14.6, 1.4, "255,80,60", 0.6)); // cafeteira
  return ls;
}

let lights: Light[] | null = null;
let lm: HTMLCanvasElement | null = null;
const RES = 0.5; // lightmap em meia resolução (suave e barato)

/** Feixes de "janela" entrando pelas paredes de cima das salas */
function drawBeams(ctx: Ctx, now: number) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const r of ROOMS) {
    const x0 = (r.x1 + 0.6) * T;
    const y0 = r.y1 * T;
    const h = (r.y2 - r.y1 + 1) * T;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + h);
    g.addColorStop(0, "rgba(255,230,180,0.10)");
    g.addColorStop(1, "rgba(255,225,170,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + T * 1.2, y0);
    ctx.lineTo(x0 + T * 2.6, y0 + h);
    ctx.lineTo(x0 + T * 1.0, y0 + h);
    ctx.closePath();
    ctx.fill();
    // poeira flutuando no feixe
    for (let i = 0; i < 5; i++) {
      const seed = r.x1 * 13 + i * 7;
      const t = ((now / 9000 + seed * 0.137) % 1 + 1) % 1;
      const px = x0 + T * (0.4 + ((seed * 31) % 10) / 10) + t * T * 1.4 + Math.sin(now / 1200 + seed) * 2;
      const py = y0 + t * h;
      ctx.fillStyle = `rgba(255,240,200,${0.5 * Math.sin(t * Math.PI)})`;
      ctx.fillRect(px, py, 1, 1);
    }
  }
  ctx.restore();
}

export function drawLighting(ctx: Ctx, now: number) {
  if (!lights) lights = buildLights();
  const W = COLS * T;
  const H = ROWS * T;
  if (!lm) {
    lm = document.createElement("canvas");
    lm.width = Math.ceil(W * RES);
    lm.height = Math.ceil(H * RES);
  }
  drawBeams(ctx, now);

  // 1) mapa de escuridão com buracos de luz
  const l = lm.getContext("2d")!;
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalCompositeOperation = "source-over";
  l.clearRect(0, 0, lm.width, lm.height);
  l.fillStyle = "rgba(20,24,48,0.2)"; // só um véu leve: o ambiente é claro, as luzes dão o acento
  l.fillRect(0, 0, lm.width, lm.height);
  l.setTransform(RES, 0, 0, RES, 0, 0);
  l.globalCompositeOperation = "destination-out";
  for (const s of lights) {
    const f = s.flicker ? 1 - s.flicker * (0.5 + 0.5 * Math.sin(now / 90 + s.x)) * Math.random() : 1;
    const g = l.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
    g.addColorStop(0, `rgba(0,0,0,${0.95 * s.power * f})`);
    g.addColorStop(0.55, `rgba(0,0,0,${0.5 * s.power * f})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    l.fillStyle = g;
    l.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lm, 0, 0, W, H);

  // 2) brilho colorido aditivo (bloom falso)
  ctx.globalCompositeOperation = "lighter";
  for (const s of lights) {
    const f = s.flicker ? 0.8 + 0.2 * Math.sin(now / 70 + s.y) : 1;
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 0.9);
    g.addColorStop(0, `rgba(${s.color},${0.13 * s.power * f})`);
    g.addColorStop(1, `rgba(${s.color},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
  }

  // 3) gradação de cor: sombras puxadas para teal, altas luzes quentes
  // luz principal (key light) de dia entrando pelo alto à esquerda
  const kg = ctx.createLinearGradient(0, 0, W * 0.8, H);
  kg.addColorStop(0, "rgba(255,236,200,0.10)");
  kg.addColorStop(1, "rgba(255,236,200,0)");
  ctx.fillStyle = kg;
  ctx.fillRect(0, 0, W, H);
  // gradação de cor suave (quente nas luzes, leve frio nas pontas)
  ctx.globalCompositeOperation = "soft-light";
  const cg = ctx.createLinearGradient(0, 0, W, H);
  cg.addColorStop(0, "rgba(255,190,120,0.18)");
  cg.addColorStop(1, "rgba(90,150,190,0.12)");
  ctx.fillStyle = cg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
