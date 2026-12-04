import { cellAt, cellDistance, sightLines } from '../../engine/grid';

/**
 * Overworld hex geometry. The same layout as the battlefield (engine/grid.ts): pointy-top hexes in odd-r offset
 * coordinates, one hex = 1 world unit from flat side to flat side. Tiles are addressed by index = y·width + x so
 * the per-tile layers can live in typed arrays.
 *
 * World space: the centre of tile (x, y) is (x + ½·(y odd), y·√3/2). The renderer and camera work in these units.
 */
export const ROW_H = Math.sqrt(3) / 2;
/** Centre-to-corner radius of a hex 1 unit wide. */
export const HEX_R = 1 / Math.sqrt(3);

export interface Dims {
  width: number;
  height: number;
}

/** Directions clockwise from east (y grows downwards): E, SE, SW, W, NW, NE. Road bitmasks use this order. */
export const DIR_NAMES = ['east', 'south-east', 'south-west', 'west', 'north-west', 'north-east'] as const;
const EVEN: [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
];
const ODD: [number, number][] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];

export const tileX = (d: Dims, i: number) => i % d.width;
export const tileY = (d: Dims, i: number) => (i / d.width) | 0;
export const tileIndex = (d: Dims, x: number, y: number) => y * d.width + x;
export const inBounds = (d: Dims, x: number, y: number) => x >= 0 && y >= 0 && x < d.width && y < d.height;

/** The neighbour of tile `i` in direction `dir` (0–5), or −1 off the map. */
export function neighbour(d: Dims, i: number, dir: number): number {
  const x = tileX(d, i);
  const y = tileY(d, i);
  const [dx, dy] = (y & 1 ? ODD : EVEN)[dir];
  const nx = x + dx;
  const ny = y + dy;
  return inBounds(d, nx, ny) ? ny * d.width + nx : -1;
}

/** All six neighbours (−1 where off the map), as a flat table: table[i·6 + dir]. */
export function neighbourTable(d: Dims): Int32Array {
  const n = d.width * d.height;
  const t = new Int32Array(n * 6);
  for (let i = 0; i < n; i++) for (let dir = 0; dir < 6; dir++) t[i * 6 + dir] = neighbour(d, i, dir);
  return t;
}

/** The direction from `a` to its neighbour `b`, or −1 if they are not adjacent. */
export function directionTo(d: Dims, a: number, b: number): number {
  for (let dir = 0; dir < 6; dir++) if (neighbour(d, a, dir) === b) return dir;
  return -1;
}

export function centreOf(d: Dims, i: number): { x: number; y: number } {
  const y = tileY(d, i);
  return { x: tileX(d, i) + (y & 1 ? 0.5 : 0), y: y * ROW_H };
}

/** Steps between two tiles (allocation-free: odd-r offset → axial). */
export function hexDistance(d: Dims, a: number, b: number): number {
  const ay = (a / d.width) | 0;
  const by = (b / d.width) | 0;
  const aq = a - ay * d.width - (ay - (ay & 1)) / 2;
  const bq = b - by * d.width - (by - (by & 1)) / 2;
  const dq = aq - bq;
  const dr = ay - by;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** The tile under a world-space point, or −1 outside the map. */
export function tileAtPoint(d: Dims, wx: number, wy: number): number {
  const p = cellAt({ x: wx, y: wy }, 'hex');
  return inBounds(d, p.x, p.y) ? p.y * d.width + p.x : -1;
}

/** Tiles within `r` steps of `i` (including `i`), clipped to the map. */
export function tilesInRadius(d: Dims, i: number, r: number): number[] {
  const cx = tileX(d, i);
  const cy = tileY(d, i);
  const out: number[] = [];
  for (let y = Math.max(0, cy - r); y <= Math.min(d.height - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r - 1); x <= Math.min(d.width - 1, cx + r + 1); x++) {
      if (cellDistance({ x: cx, y: cy }, { x, y }, 'hex') <= r) out.push(y * d.width + x);
    }
  }
  return out;
}

/**
 * The tiles a straight line from `a` to `b` passes through (without the end tiles), as two traces nudged to either
 * side so a line along an edge gives both readings – callers can be lenient and take the clearer one.
 */
export function lineBetween(d: Dims, a: number, b: number): [number[], number[]] {
  const [l1, l2] = sightLines({ x: tileX(d, a), y: tileY(d, a) }, { x: tileX(d, b), y: tileY(d, b) }, 'hex');
  const conv = (l: { x: number; y: number }[]) => l.filter((p) => inBounds(d, p.x, p.y)).map((p) => p.y * d.width + p.x);
  return [conv(l1), conv(l2)];
}

/** Corner `k` (0–5) of a pointy-top hex centred on (cx, cy), corner 0 at the top, going clockwise. */
export function hexCorner(cx: number, cy: number, k: number, r = HEX_R): { x: number; y: number } {
  const a = ((60 * k - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

/** The two corners of the edge facing direction `dir` (0 = east). */
export function edgeCorners(cx: number, cy: number, dir: number): [{ x: number; y: number }, { x: number; y: number }] {
  // Direction `dir` points at 60·dir degrees; its edge spans the corners at ±30° from there.
  const at = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return { x: cx + HEX_R * Math.cos(a), y: cy + HEX_R * Math.sin(a) };
  };
  return [at(60 * dir - 30), at(60 * dir + 30)];
}

/** Midpoint of the edge facing `dir` (half a hex from the centre). */
export function edgeMid(cx: number, cy: number, dir: number): { x: number; y: number } {
  const a = (60 * dir * Math.PI) / 180;
  return { x: cx + 0.5 * Math.cos(a), y: cy + 0.5 * Math.sin(a) };
}
