import { BIOMES, type Biome } from '../world/biomes';
import { ROW_H, centreOf, edgeCorners, edgeMid } from '../world/hex';
import { hash32 } from '../world/rng';
import type { WorldData } from '../world/types';

/**
 * Vector detail baked into map chunks: trees, mountains, hills, dunes, mesas, reeds, cracks and waves; rivers,
 * roads and realm borders. Everything is drawn in world units (the caller sets the transform), deterministic per
 * tile, and painter-sorted by y so features overlap correctly across chunk edges.
 *
 * Detail levels: 1 = regional (a few simple shapes per hex), 2 = tactical (full illustrations).
 */
export type Detail = 0 | 1 | 2;

type Ctx = CanvasRenderingContext2D;
interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const INK = 'rgba(42,32,22,0.75)';
const rnd = (i: number, k: number) => hash32(i, k) / 4294967296;

/** Tiles whose centres lie in the rectangle grown by `m` units, top row first. */
export function tilesIn(w: WorldData, r: Rect, m = 1): number[] {
  const out: number[] = [];
  const ry0 = Math.max(0, Math.floor((r.y0 - m) / ROW_H));
  const ry1 = Math.min(w.height - 1, Math.ceil((r.y1 + m) / ROW_H));
  const cx0 = Math.max(0, Math.floor(r.x0 - m - 0.5));
  const cx1 = Math.min(w.width - 1, Math.ceil(r.x1 + m));
  for (let y = ry0; y <= ry1; y++) for (let x = cx0; x <= cx1; x++) out.push(y * w.width + x);
  return out;
}

// ---------------------------------------------------------------------------
// Sprites
// ---------------------------------------------------------------------------

interface Sprite {
  y: number;
  draw: () => void;
}

function shade(rgb: [number, number, number], k: number, a = 1): string {
  return `rgba(${Math.round(rgb[0] * k)},${Math.round(rgb[1] * k)},${Math.round(rgb[2] * k)},${a})`;
}

function deciduous(c: Ctx, x: number, y: number, s: number, base: [number, number, number], detail: Detail, hi: [number, number, number] = [120, 150, 80]) {
  c.fillStyle = 'rgba(20,24,10,0.28)';
  c.beginPath();
  c.ellipse(x + 0.03 * s, y + 0.01 * s, 0.11 * s, 0.04 * s, 0, 0, Math.PI * 2);
  c.fill();
  if (detail === 2) {
    c.fillStyle = '#4a3622';
    c.fillRect(x - 0.012 * s, y - 0.08 * s, 0.024 * s, 0.08 * s);
  }
  c.fillStyle = shade(base, 1);
  c.beginPath();
  c.arc(x, y - 0.13 * s, 0.1 * s, 0, Math.PI * 2);
  if (detail === 2) {
    c.arc(x - 0.06 * s, y - 0.09 * s, 0.065 * s, 0, Math.PI * 2);
    c.arc(x + 0.06 * s, y - 0.09 * s, 0.065 * s, 0, Math.PI * 2);
  }
  c.fill();
  if (detail === 2) {
    c.strokeStyle = 'rgba(25,30,15,0.55)';
    c.lineWidth = 0.012;
    c.stroke();
  }
  c.fillStyle = shade(hi, 1, 0.75);
  c.beginPath();
  c.arc(x - 0.035 * s, y - 0.165 * s, 0.045 * s, 0, Math.PI * 2);
  c.fill();
}

function conifer(c: Ctx, x: number, y: number, s: number, base: [number, number, number], detail: Detail, snow: boolean) {
  c.fillStyle = 'rgba(15,20,10,0.28)';
  c.beginPath();
  c.ellipse(x + 0.03 * s, y + 0.01 * s, 0.08 * s, 0.03 * s, 0, 0, Math.PI * 2);
  c.fill();
  const tiers = detail === 2 ? 3 : 1;
  for (let t = 0; t < tiers; t++) {
    const top = y - (0.34 - t * 0.07) * s;
    const bot = y - (0.12 - t * 0.06) * s - (tiers === 1 ? -0.08 * s : 0);
    const half = (0.07 + t * 0.022) * s;
    c.fillStyle = shade(base, 0.85);
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x + half, bot);
    c.lineTo(x - half, bot);
    c.closePath();
    c.fill();
    c.fillStyle = shade(base, 1.25);
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x, bot);
    c.lineTo(x - half, bot);
    c.closePath();
    c.fill();
    if (snow && t === 0) {
      c.fillStyle = 'rgba(240,244,248,0.9)';
      c.beginPath();
      c.moveTo(x, top);
      c.lineTo(x + half * 0.45, top + (bot - top) * 0.4);
      c.lineTo(x - half * 0.45, top + (bot - top) * 0.4);
      c.closePath();
      c.fill();
    }
  }
  if (detail === 2) {
    c.strokeStyle = 'rgba(20,25,15,0.5)';
    c.lineWidth = 0.01;
    c.beginPath();
    c.moveTo(x, y - 0.34 * s);
    c.lineTo(x, y);
    c.stroke();
  }
}

function elderTree(c: Ctx, x: number, y: number, s: number, detail: Detail, i: number) {
  c.fillStyle = 'rgba(20,30,10,0.25)';
  c.beginPath();
  c.ellipse(x + 0.04 * s, y + 0.01 * s, 0.14 * s, 0.045 * s, 0, 0, Math.PI * 2);
  c.fill();
  if (detail === 2) {
    c.strokeStyle = '#ddd6c0';
    c.lineWidth = 0.03 * s;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x - 0.02 * s, y - 0.12 * s, x + 0.005 * s, y - 0.2 * s);
    c.stroke();
  }
  c.fillStyle = rnd(i, 93) < 0.5 ? '#3f6e4a' : '#4a7a50';
  c.beginPath();
  c.ellipse(x, y - 0.25 * s, 0.16 * s, 0.12 * s, 0, 0, Math.PI * 2);
  if (detail === 2) {
    c.ellipse(x - 0.09 * s, y - 0.2 * s, 0.09 * s, 0.07 * s, 0, 0, Math.PI * 2);
    c.ellipse(x + 0.1 * s, y - 0.21 * s, 0.09 * s, 0.07 * s, 0, 0, Math.PI * 2);
  }
  c.fill();
  if (detail === 2) {
    c.strokeStyle = 'rgba(20,40,25,0.55)';
    c.lineWidth = 0.01;
    c.stroke();
  }
  c.fillStyle = 'rgba(176,206,150,0.8)';
  c.beginPath();
  c.ellipse(x - 0.05 * s, y - 0.3 * s, 0.07 * s, 0.045 * s, 0, 0, Math.PI * 2);
  c.fill();
  if (detail === 2 && rnd(i, 91) < 0.45) {
    // Golden leaves catching the light.
    c.fillStyle = 'rgba(232,206,110,0.85)';
    for (let k = 0; k < 4; k++) c.fillRect(x + (rnd(i, 92 + k) - 0.5) * 0.2 * s, y - 0.3 * s + rnd(i, 96 + k) * 0.12 * s, 0.018, 0.018);
  }
}

function darkTree(c: Ctx, x: number, y: number, s: number, detail: Detail, i: number) {
  if (detail === 2 && rnd(i, 81) < 0.15) {
    // A dead, twisted tree.
    c.strokeStyle = '#2a221c';
    c.lineWidth = 0.022 * s;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 0.01, y - 0.22 * s);
    c.moveTo(x + 0.005, y - 0.14 * s);
    c.lineTo(x - 0.08 * s, y - 0.24 * s);
    c.moveTo(x + 0.008, y - 0.18 * s);
    c.lineTo(x + 0.09 * s, y - 0.28 * s);
    c.stroke();
    return;
  }
  conifer(c, x, y, s * 1.1, [30, 44, 34], detail, false);
}

function mountain(c: Ctx, x: number, y: number, s: number, snowLine: number, detail: Detail, i: number) {
  // Every peak a little different: lopsided flanks, height and tint.
  const wl = (0.32 + rnd(i, 62) * 0.18) * s;
  const wr = (0.32 + rnd(i, 63) * 0.18) * s;
  const h = (0.5 + rnd(i, 64) * 0.3) * s;
  const px = x + (rnd(i, 61) - 0.5) * 0.18 * s;
  const py = y - h;
  const tone = 0.9 + rnd(i, 65) * 0.2;
  const sh = (r: number, g: number, b: number) => `rgb(${Math.round(r * tone)},${Math.round(g * tone)},${Math.round(b * tone)})`;
  // Shadow side.
  c.fillStyle = sh(104, 94, 80);
  c.beginPath();
  c.moveTo(x - wl, y);
  c.lineTo(px, py);
  c.lineTo(x + wr, y);
  c.closePath();
  c.fill();
  // Lit side (north-west light).
  const ridgeX = px + (x - px) * 0.3 + 0.04 * s;
  c.fillStyle = sh(172, 160, 138);
  c.beginPath();
  c.moveTo(x - wl, y);
  c.lineTo(px, py);
  c.lineTo(ridgeX, y);
  c.closePath();
  c.fill();
  if (snowLine < 1) {
    const sy = py + h * snowLine;
    const t = snowLine;
    c.fillStyle = '#f2f4f6';
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(px + (x + wr - px) * t, sy);
    c.lineTo(px + (ridgeX - px) * t + 0.03 * s, sy + 0.04 * s);
    c.lineTo(px + (ridgeX - px) * t - 0.02 * s, sy - 0.02 * s);
    c.lineTo(px + (x - wl - px) * t, sy);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(160,175,195,0.8)';
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(px + (x + wr - px) * t, sy);
    c.lineTo(px + (ridgeX - px) * t + 0.03 * s, sy + 0.04 * s);
    c.closePath();
    c.fill();
  }
  if (detail === 2) {
    c.strokeStyle = INK;
    c.lineWidth = 0.016;
    c.beginPath();
    c.moveTo(x - wl, y);
    c.lineTo(px, py);
    c.lineTo(x + wr, y);
    c.stroke();
    c.lineWidth = 0.01;
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(ridgeX, y);
    // Hatching on the shadow side.
    for (let k = 1; k <= 3; k++) {
      const t = k / 4;
      c.moveTo(px + (x + wr - px) * t, py + h * t);
      c.lineTo(px + (ridgeX - px) * t + (x + wr - px) * t * 0.25, py + h * t + 0.06 * s);
    }
    c.stroke();
  }
}

function hill(c: Ctx, x: number, y: number, s: number, detail: Detail, base: [number, number, number]) {
  const w = 0.3 * s;
  const h = 0.2 * s;
  c.fillStyle = shade(base, 0.8);
  c.beginPath();
  c.moveTo(x - w, y);
  c.quadraticCurveTo(x, y - h * 2, x + w, y);
  c.closePath();
  c.fill();
  c.fillStyle = shade(base, 1.15);
  c.beginPath();
  c.moveTo(x - w, y);
  c.quadraticCurveTo(x - w * 0.3, y - h * 1.9, x + w * 0.05, y - h * 0.95);
  c.quadraticCurveTo(x - w * 0.2, y - h * 0.3, x - w * 0.2, y);
  c.closePath();
  c.fill();
  if (detail === 2) {
    c.strokeStyle = INK;
    c.lineWidth = 0.014;
    c.beginPath();
    c.moveTo(x - w, y);
    c.quadraticCurveTo(x, y - h * 2, x + w, y);
    c.stroke();
    c.lineWidth = 0.008;
    c.beginPath();
    for (let k = 0; k < 3; k++) {
      const hx = x + w * (0.25 + k * 0.18);
      c.moveTo(hx, y - h * (0.7 - k * 0.2));
      c.lineTo(hx + 0.03 * s, y - 0.01);
    }
    c.stroke();
  }
}

function dune(c: Ctx, x: number, y: number, s: number) {
  c.lineWidth = 0.02 * s;
  c.strokeStyle = 'rgba(244,222,170,0.9)';
  c.beginPath();
  c.moveTo(x - 0.22 * s, y);
  c.quadraticCurveTo(x - 0.05 * s, y - 0.12 * s, x + 0.2 * s, y - 0.02 * s);
  c.stroke();
  c.strokeStyle = 'rgba(160,120,70,0.7)';
  c.lineWidth = 0.014 * s;
  c.beginPath();
  c.moveTo(x - 0.1 * s, y + 0.03 * s);
  c.quadraticCurveTo(x + 0.06 * s, y - 0.07 * s, x + 0.2 * s, y + 0.01 * s);
  c.stroke();
}

function mesa(c: Ctx, x: number, y: number, s: number, detail: Detail) {
  const tw = 0.15 * s;
  const bw = 0.26 * s;
  const h = 0.22 * s;
  c.fillStyle = '#8a4a2c';
  c.beginPath();
  c.moveTo(x - bw, y);
  c.lineTo(x - tw, y - h);
  c.lineTo(x + tw, y - h);
  c.lineTo(x + bw, y);
  c.closePath();
  c.fill();
  c.fillStyle = '#c2724a';
  c.beginPath();
  c.moveTo(x - bw, y);
  c.lineTo(x - tw, y - h);
  c.lineTo(x, y - h);
  c.lineTo(x - 0.02 * s, y);
  c.closePath();
  c.fill();
  c.fillStyle = '#d89a6a';
  c.fillRect(x - tw, y - h - 0.02 * s, tw * 2, 0.025 * s);
  if (detail === 2) {
    c.strokeStyle = 'rgba(80,40,20,0.55)';
    c.lineWidth = 0.008;
    c.beginPath();
    for (let k = 1; k <= 3; k++) {
      const t = k / 4;
      c.moveTo(x - tw - (bw - tw) * t, y - h + h * t);
      c.lineTo(x + tw + (bw - tw) * t, y - h + h * t);
    }
    c.stroke();
    c.strokeStyle = INK;
    c.lineWidth = 0.012;
    c.beginPath();
    c.moveTo(x - bw, y);
    c.lineTo(x - tw, y - h - 0.02 * s);
    c.lineTo(x + tw, y - h - 0.02 * s);
    c.lineTo(x + bw, y);
    c.stroke();
  }
}

function reeds(c: Ctx, x: number, y: number, s: number, i: number) {
  c.fillStyle = 'rgba(80,110,118,0.75)';
  c.beginPath();
  c.ellipse(x + 0.05 * s, y + 0.01 * s, 0.09 * s, 0.035 * s, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#4b5a30';
  c.lineWidth = 0.012;
  c.beginPath();
  for (let k = 0; k < 5; k++) {
    const rx = x - 0.06 * s + k * 0.025 * s;
    c.moveTo(rx, y);
    c.lineTo(rx + (rnd(i, 70 + k) - 0.5) * 0.04 * s, y - (0.07 + rnd(i, 75 + k) * 0.06) * s);
  }
  c.stroke();
}

function tuft(c: Ctx, x: number, y: number, s: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = 0.01;
  c.beginPath();
  c.moveTo(x - 0.03 * s, y - 0.05 * s);
  c.lineTo(x, y);
  c.lineTo(x + 0.035 * s, y - 0.055 * s);
  c.moveTo(x, y);
  c.lineTo(x + 0.004, y - 0.06 * s);
  c.stroke();
}

function crack(c: Ctx, x: number, y: number, s: number, i: number) {
  c.strokeStyle = 'rgba(25,18,16,0.7)';
  c.lineWidth = 0.012;
  c.beginPath();
  c.moveTo(x - 0.15 * s, y);
  let cx = x - 0.15 * s;
  let cy = y;
  for (let k = 0; k < 4; k++) {
    cx += 0.08 * s;
    cy += (rnd(i, 40 + k) - 0.5) * 0.1 * s;
    c.lineTo(cx, cy);
  }
  c.stroke();
  if (rnd(i, 49) < 0.3) {
    c.fillStyle = 'rgba(214,92,40,0.85)';
    c.beginPath();
    c.arc(cx, cy, 0.02 * s, 0, Math.PI * 2);
    c.fill();
  }
}

function wave(c: Ctx, x: number, y: number, s: number) {
  c.strokeStyle = 'rgba(190,214,220,0.4)';
  c.lineWidth = 0.012;
  c.beginPath();
  c.moveTo(x - 0.08 * s, y);
  c.quadraticCurveTo(x - 0.04 * s, y - 0.04 * s, x, y);
  c.quadraticCurveTo(x + 0.04 * s, y - 0.04 * s, x + 0.08 * s, y);
  c.stroke();
}

/** Sprites for one tile. `inBiome(x, y)`: is a point still on this tile's ground (after the ground warp)? */
function tileSprites(w: WorldData, i: number, detail: Detail, out: Sprite[], c: Ctx, inBiome: (x: number, y: number) => boolean, hasSite: boolean) {
  const b: Biome = BIOMES[w.biome[i]];
  const cen = centreOf(w, i);
  const temp = w.temperature[i];
  const roadHere = w.roads[i] !== 0;
  const place = (k: number, spread = 0.42): [number, number] => {
    const a = rnd(i, k) * Math.PI * 2;
    const r = Math.sqrt(rnd(i, k + 100)) * spread;
    return [cen.x + Math.cos(a) * r, cen.y + Math.sin(a) * r * 0.9];
  };
  const add = (k: number, n: number, draw: (x: number, y: number, s: number, k: number) => void, spread?: number, size = 1) => {
    for (let q = 0; q < n; q++) {
      const [x, y] = place(k + q, spread);
      if (hasSite && Math.hypot(x - cen.x, y - cen.y) < 0.3) continue;
      if (!inBiome(x, y)) continue;
      const s = size * (0.8 + rnd(i, k + q + 300) * 0.45);
      out.push({ y, draw: () => draw(x, y, s, k + q) });
    }
  };
  const d2 = detail === 2;
  switch (b) {
    case 'forest': {
      const base: [number, number, number] = rnd(i, 1) < 0.5 ? [52, 82, 40] : [62, 90, 44];
      add(10, d2 ? (roadHere ? 5 : 9) : 3, (x, y, s, k) => deciduous(c, x, y, s * (d2 ? 1 : 1.5), rnd(i, k + 7) < 0.25 ? [70, 96, 46] : base, detail), 0.48);
      break;
    }
    case 'elderwood':
      add(10, d2 ? (roadHere ? 3 : 5) : 2, (x, y, s, k) => elderTree(c, x, y, s * (d2 ? 1.15 : 1.5), detail, i * 7 + k), 0.46);
      break;
    case 'darkwood':
      add(10, d2 ? (roadHere ? 6 : 10) : 3, (x, y, s, k) => darkTree(c, x, y, s * (d2 ? 1 : 1.4), detail, i * 13 + k), 0.48);
      break;
    case 'taiga':
      add(10, d2 ? (roadHere ? 6 : 10) : 3, (x, y, s) => conifer(c, x, y, s * (d2 ? 1 : 1.4), [44, 72, 56], detail, temp < 0.22), 0.48);
      break;
    case 'mountains':
    case 'peaks': {
      const snow = b === 'peaks' ? 0.55 : temp < 0.25 || w.elevation[i] > 0.85 ? 0.4 : temp < 0.4 ? 0.28 : 1;
      const big = (b === 'peaks' ? 1.3 : 1.05) * (0.8 + rnd(i, 4) * 0.4);
      const mx = cen.x + (rnd(i, 3) - 0.5) * 0.4;
      const my = cen.y + 0.2 + (rnd(i, 5) - 0.5) * 0.25;
      out.push({ y: my, draw: () => mountain(c, mx, my, big, snow, detail, i) });
      add(20, d2 ? 2 + (rnd(i, 6) < 0.4 ? 1 : 0) : 1, (x, y, s, k) => mountain(c, x, y + 0.12, s * (0.45 + rnd(i, k + 9) * 0.3), snow === 1 ? 1 : Math.min(1, snow + 0.15), detail, i * 3 + k), 0.46);
      break;
    }
    case 'hills': {
      const base: [number, number, number] = [126, 122, 78];
      add(30, d2 ? 3 : 1, (x, y, s) => hill(c, x, y + 0.1, s * (d2 ? 0.9 : 1.3), detail, base), 0.35);
      if (d2) add(35, 3, (x, y, s) => tuft(c, x, y, s, 'rgba(70,80,40,0.6)'));
      break;
    }
    case 'desert':
      add(40, d2 ? 3 : 1, (x, y, s) => dune(c, x, y, s * (d2 ? 1 : 1.4)), 0.4);
      break;
    case 'badlands':
      add(45, d2 ? 2 : 1, (x, y, s) => mesa(c, x, y + 0.1, s * (d2 ? 0.9 : 1.3), detail), 0.35);
      break;
    case 'marsh':
      if (d2) add(50, 4, (x, y, s, k) => reeds(c, x, y, s, i * 5 + k));
      break;
    case 'grassland':
      if (d2) add(55, 4, (x, y, s) => tuft(c, x, y, s, 'rgba(62,84,36,0.55)'));
      if (d2 && rnd(i, 59) < 0.06) add(60, 1, (x, y, s) => deciduous(c, x, y, s, [62, 92, 46], detail));
      break;
    case 'steppe':
      if (d2) add(65, 3, (x, y, s) => tuft(c, x, y, s, 'rgba(120,104,60,0.6)'));
      break;
    case 'ashland':
      if (d2) add(70, 3, (x, y, s, k) => crack(c, x, y, s, i * 3 + k));
      if (d2 && rnd(i, 79) < 0.15) add(80, 1, (x, y, s, k) => darkTree(c, x, y, s * 0.8, detail, 1 + k * 0));
      break;
    case 'tundra':
      if (d2)
        add(85, 3, (x, y, s) => {
          c.fillStyle = 'rgba(244,246,250,0.65)';
          c.beginPath();
          c.ellipse(x, y, 0.08 * s, 0.03 * s, 0, 0, Math.PI * 2);
          c.fill();
        });
      break;
    case 'sea':
    case 'ocean':
      if (d2 && rnd(i, 89) < 0.35) add(90, 1, (x, y, s) => wave(c, x, y, s), 0.4);
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Rivers, roads, borders
// ---------------------------------------------------------------------------

/** Upstream tiles per river tile (built once per world). */
export function riverUpstream(w: WorldData): Map<number, number[]> {
  const up = new Map<number, number[]>();
  for (let i = 0; i < w.riverTo.length; i++) {
    const d = w.riverTo[i];
    if (d < 0) continue;
    if (!up.has(d)) up.set(d, []);
    up.get(d)!.push(i);
  }
  return up;
}

function riverWidth(w: WorldData, i: number): number {
  return 0.045 + 0.13 * Math.sqrt(Math.min(1, w.riverFlow[i] / (w.riverMajor * 2.5)));
}

export function drawRivers(c: Ctx, w: WorldData, tiles: number[], up: Map<number, number[]>, detail: Detail, scale = 1): void {
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const jit = (i: number) => {
    const cc = centreOf(w, i);
    return { x: cc.x + (rnd(i, 501) - 0.5) * 0.22, y: cc.y + (rnd(i, 502) - 0.5) * 0.22 };
  };
  for (const pass of [0, 1]) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = pass === 0 ? 'rgba(36,52,58,0.55)' : detail === 0 ? '#3e6f8a' : '#4f86a0';
    for (const i of tiles) {
      const d = w.riverTo[i];
      if (d < 0) continue;
      const cc = jit(i);
      const dc = w.riverTo[d] >= 0 ? jit(d) : centreOf(w, d);
      const end = w.riverTo[d] >= 0 ? mid(cc, dc) : { x: cc.x + (dc.x - cc.x) * 0.8, y: cc.y + (dc.y - cc.y) * 0.8 };
      const ups = up.get(i) ?? [];
      const width = (riverWidth(w, i) + (pass === 0 ? 0.035 : 0)) * scale;
      c.lineWidth = width;
      c.beginPath();
      if (!ups.length) {
        c.moveTo(cc.x, cc.y);
        c.lineTo(end.x, end.y);
      } else {
        for (const u of ups) {
          const s = mid(jit(u), cc);
          c.moveTo(s.x, s.y);
          c.quadraticCurveTo(cc.x, cc.y, end.x, end.y);
        }
      }
      c.stroke();
    }
  }
  if (detail === 2) {
    // Fords and bridges.
    for (const i of tiles) {
      if (!w.crossing[i]) continue;
      const cc = jit(i);
      if (w.crossing[i] === 1) {
        c.fillStyle = '#cfc6ac';
        for (let k = -2; k <= 2; k++) {
          c.beginPath();
          c.arc(cc.x + k * 0.06, cc.y + (k & 1) * 0.02, 0.025, 0, Math.PI * 2);
          c.fill();
        }
      } else {
        let dir = 0;
        for (let q = 0; q < 6; q++) if (w.roads[i] & (1 << q)) dir = q;
        const ang = (dir * Math.PI) / 3;
        c.save();
        c.translate(cc.x, cc.y);
        c.rotate(ang);
        c.fillStyle = '#8a6a44';
        c.strokeStyle = INK;
        c.lineWidth = 0.014;
        c.fillRect(-0.2, -0.06, 0.4, 0.12);
        c.strokeRect(-0.2, -0.06, 0.4, 0.12);
        c.restore();
      }
    }
  }
}

export function drawRoads(c: Ctx, w: WorldData, tiles: number[], detail: Detail, scale = 1): void {
  const pass = (style: string, width: number, dash: number[]) => {
    c.strokeStyle = style;
    c.lineWidth = width * scale;
    c.setLineDash(dash);
    c.lineCap = dash.length ? 'butt' : 'round';
    c.beginPath();
    for (const i of tiles) {
      const m = w.roads[i];
      if (!m) continue;
      const cc = centreOf(w, i);
      const dirs: number[] = [];
      for (let q = 0; q < 6; q++) if (m & (1 << q)) dirs.push(q);
      if (dirs.length === 2) {
        const a = edgeMid(cc.x, cc.y, dirs[0]);
        const b = edgeMid(cc.x, cc.y, dirs[1]);
        c.moveTo(a.x, a.y);
        c.quadraticCurveTo(cc.x, cc.y, b.x, b.y);
      } else
        for (const q of dirs) {
          const e = edgeMid(cc.x, cc.y, q);
          c.moveTo(cc.x, cc.y);
          c.lineTo(e.x, e.y);
        }
    }
    c.stroke();
  };
  if (detail === 2) {
    pass('rgba(84,58,32,0.7)', 0.07, []);
    pass('rgba(214,192,146,0.9)', 0.03, [0.09, 0.07]);
  } else if (detail === 1) pass('rgba(96,64,34,0.75)', 0.09, []);
  else pass('rgba(110,72,38,0.65)', 0.22, []);
  c.setLineDash([]);
}

export function drawBorders(c: Ctx, w: WorldData, tiles: number[], detail: Detail, scale = 1): void {
  const land = (i: number) => w.biome[i] > 2;
  for (const i of tiles) {
    const ri = w.realm[i];
    if (!land(i)) continue;
    const cc = centreOf(w, i);
    for (let q = 0; q < 6; q++) {
      const j = w.neighbours[i * 6 + q];
      if (j < 0 || !land(j)) continue;
      const rj = w.realm[j];
      if (ri === rj || ri < 0) continue;
      // Each tile paints its own realm's colour along its side of the edge.
      const [a, b] = edgeCorners(cc.x, cc.y, q);
      const ix = (cc.x - (a.x + b.x) / 2) * 0.22;
      const iy = (cc.y - (a.y + b.y) / 2) * 0.22;
      c.strokeStyle = w.realms[ri].color;
      c.globalAlpha = detail === 2 ? 0.45 : 0.6;
      c.lineWidth = (detail === 2 ? 0.09 : 0.14) * scale;
      c.beginPath();
      c.moveTo(a.x + ix, a.y + iy);
      c.lineTo(b.x + ix, b.y + iy);
      c.stroke();
      c.globalAlpha = 1;
      if (q < 3 || rj < 0) {
        c.strokeStyle = 'rgba(60,30,24,0.7)';
        c.lineWidth = (detail === 2 ? 0.025 : 0.04) * scale;
        c.setLineDash(detail === 2 ? [0.1, 0.06] : []);
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();
        c.setLineDash([]);
      }
    }
  }
}

/** Draw every feature for the tiles around a chunk rectangle (painter-sorted). */
export function drawFeatures(c: Ctx, w: WorldData, r: Rect, detail: Detail, inBiome: (tile: number, x: number, y: number) => boolean): void {
  const sprites: Sprite[] = [];
  for (const i of tilesIn(w, r, 1)) {
    tileSprites(w, i, detail, sprites, c, (x, y) => inBiome(i, x, y), w.siteAt.has(i));
  }
  sprites.sort((a, b) => a.y - b.y);
  for (const s of sprites) s.draw();
}

