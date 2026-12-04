import { HEX_R } from '../world/hex';
import type { WorldData } from '../world/types';
import { drawBorders, drawFeatures, drawRivers, drawRoads, riverUpstream, tilesIn, type Detail } from './features';
import { TerrainField } from './ground';

/**
 * Level-of-detail map tiles.
 *
 * - LOD 0: the whole world painted once at 4 px per hex (strategic view, minimap, and the fallback under
 *   everything else).
 * - LOD 1: 20×20-hex chunks at 12 px per hex with simple features (regional view).
 * - LOD 2: 10×10-hex chunks at 56 px per hex with full illustrations (tactical view). Ground is painted at
 *   14 px per hex and upscaled; features are drawn at full resolution.
 *
 * Chunks are built lazily within a per-frame time budget, nearest to the view centre first, and kept in an LRU
 * cache. Static content only – fog, sites, the party and weather are drawn every frame on top.
 */
export interface LodSpec {
  ppu: number;
  /** Chunk edge in world units. */
  size: number;
  /** Resolution the ground is painted at before upscaling. */
  groundPpu: number;
  detail: Detail;
  cap: number;
}

export const LODS: LodSpec[] = [
  { ppu: 4, size: Infinity, groundPpu: 4, detail: 0, cap: 1 },
  { ppu: 12, size: 20, groundPpu: 12, detail: 1, cap: 60 },
  { ppu: 56, size: 10, groundPpu: 14, detail: 2, cap: 44 },
];

/** The LOD for a zoom in device pixels per hex. */
export const lodFor = (devicePpu: number): 0 | 1 | 2 => (devicePpu >= 24 ? 2 : devicePpu >= 7 ? 1 : 0);

export const ORIGIN_X = -0.5;
export const ORIGIN_Y = -HEX_R;

export interface Chunk {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  size: number;
}

const mkCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

/** A soft paper-grain tile laid over the tactical chunks. */
function grainTile(): HTMLCanvasElement {
  const c = mkCanvas(128, 128);
  const g = c.getContext('2d')!;
  const img = g.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const v = 128 + (Math.random() - 0.5) * 70;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v * 0.97;
    img.data[i * 4 + 2] = v * 0.9;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export class ChunkCache {
  readonly field: TerrainField;
  readonly worldImage: HTMLCanvasElement;
  readonly worldExtent: { x: number; y: number; w: number; h: number };
  private readonly up: Map<number, number[]>;
  private readonly cache = new Map<string, Chunk>();
  private queue = new Map<string, { lod: 1 | 2; cx: number; cy: number; pri: number }>();
  private grain: HTMLCanvasElement | null = null;

  constructor(readonly world: WorldData) {
    this.field = new TerrainField(world);
    this.up = riverUpstream(world);
    const w = world.width + 0.5;
    const h = (world.height - 1) * (Math.sqrt(3) / 2) + 2 * HEX_R;
    this.worldExtent = { x: ORIGIN_X, y: ORIGIN_Y, w, h };
    this.worldImage = this.paintWorld();
  }

  private paintWorld(): HTMLCanvasElement {
    const spec = LODS[0];
    const { x, y, w, h } = this.worldExtent;
    const pw = Math.ceil(w * spec.ppu);
    const ph = Math.ceil(h * spec.ppu);
    const c = mkCanvas(pw, ph);
    const g = c.getContext('2d')!;
    const img = g.createImageData(pw, ph);
    this.field.paint(img.data, pw, ph, x, y, spec.ppu);
    g.putImageData(img, 0, 0);
    g.setTransform(spec.ppu, 0, 0, spec.ppu, -x * spec.ppu, -y * spec.ppu);
    const all = tilesIn(this.world, { x0: x, y0: y, x1: x + w, y1: y + h }, 0);
    const major = all.filter((i) => this.world.riverFlow[i] >= this.world.riverMinor * 2);
    drawRivers(g, this.world, major, this.up, 0, 1.6);
    drawRoads(g, this.world, all, 0);
    drawBorders(g, this.world, all, 0, 1.8);
    return c;
  }

  key(lod: number, cx: number, cy: number): string {
    return `${lod}:${cx}:${cy}`;
  }

  /** A cached chunk (refreshes its LRU position), or null. */
  get(lod: 1 | 2, cx: number, cy: number): Chunk | null {
    const k = this.key(lod, cx, cy);
    const c = this.cache.get(k);
    if (c) {
      this.cache.delete(k);
      this.cache.set(k, c);
    }
    return c ?? null;
  }

  peek(lod: 1 | 2, cx: number, cy: number): Chunk | null {
    return this.cache.get(this.key(lod, cx, cy)) ?? null;
  }

  request(lod: 1 | 2, cx: number, cy: number, pri: number): void {
    const k = this.key(lod, cx, cy);
    if (this.cache.has(k)) return;
    const q = this.queue.get(k);
    if (!q || q.pri > pri) this.queue.set(k, { lod, cx, cy, pri });
  }

  /** Forget queued requests that are no longer wanted (the view moved on). */
  clearQueue(): void {
    this.queue.clear();
  }

  get pending(): number {
    return this.queue.size;
  }

  /** Build queued chunks, nearest first, for up to `budgetMs`. Always builds at least one. */
  build(budgetMs: number): number {
    const start = performance.now();
    let built = 0;
    while (this.queue.size) {
      let best: { k: string; v: { lod: 1 | 2; cx: number; cy: number; pri: number } } | null = null;
      for (const [k, v] of this.queue) if (!best || v.pri < best.v.pri) best = { k, v };
      this.queue.delete(best!.k);
      const { lod, cx, cy } = best!.v;
      this.store(lod, cx, cy, this.paintChunk(lod, cx, cy));
      built++;
      if (performance.now() - start > budgetMs) break;
    }
    return built;
  }

  private store(lod: 1 | 2, cx: number, cy: number, c: Chunk): void {
    this.cache.set(this.key(lod, cx, cy), c);
    const cap = LODS[lod].cap;
    let n = 0;
    for (const k of this.cache.keys()) if (k.startsWith(`${lod}:`)) n++;
    for (const k of this.cache.keys()) {
      if (n <= cap) break;
      if (k.startsWith(`${lod}:`)) {
        this.cache.delete(k);
        n--;
      }
    }
  }

  private paintChunk(lod: 1 | 2, cx: number, cy: number): Chunk {
    const spec = LODS[lod];
    const S = spec.size;
    const x = ORIGIN_X + cx * S;
    const y = ORIGIN_Y + cy * S;
    const px = Math.ceil(S * spec.ppu);
    const canvas = mkCanvas(px, px);
    const g = canvas.getContext('2d')!;
    // Ground.
    const gp = Math.ceil(S * spec.groundPpu);
    if (spec.groundPpu === spec.ppu) {
      const img = g.createImageData(gp, gp);
      this.field.paint(img.data, gp, gp, x, y, spec.groundPpu);
      g.putImageData(img, 0, 0);
    } else {
      const tmp = mkCanvas(gp, gp);
      const tg = tmp.getContext('2d')!;
      const img = tg.createImageData(gp, gp);
      this.field.paint(img.data, gp, gp, x, y, spec.groundPpu);
      tg.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(tmp, 0, 0, px, px);
      // Paper grain so the upscaled ground doesn't look smeared.
      this.grain ??= grainTile();
      g.globalCompositeOperation = 'overlay';
      g.globalAlpha = 0.22;
      g.fillStyle = g.createPattern(this.grain, 'repeat')!;
      g.fillRect(0, 0, px, px);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    // Vectors in world units.
    g.setTransform(spec.ppu, 0, 0, spec.ppu, -x * spec.ppu, -y * spec.ppu);
    const rect = { x0: x, y0: y, x1: x + S, y1: y + S };
    const tiles = tilesIn(this.world, rect, 1);
    const w = this.world;
    drawFeatures(g, w, rect, spec.detail, (tile, fx, fy) => {
      const t = this.field.tileAt(fx, fy);
      return t >= 0 && w.biome[t] === w.biome[tile];
    });
    drawRivers(g, w, tiles, this.up, spec.detail);
    drawRoads(g, w, tiles, spec.detail);
    drawBorders(g, w, tiles, spec.detail);
    return { canvas, x, y, size: S };
  }
}
