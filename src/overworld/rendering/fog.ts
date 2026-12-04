import { perlin } from '../generation/noise';
import { HEX_R, ROW_H } from '../world/hex';
import type { WorldData } from '../world/types';
import type { Camera } from './camera';
import type { TerrainField } from './ground';

/**
 * Fog of war, drawn as the unfinished parts of a parchment map.
 *
 * The mask has MASK_PPU pixels per hex. Each pixel looks up its hex through the same domain warp as the painted
 * ground, so the edge of the known world follows the land's organic shapes rather than hexagons. Alpha:
 * unexplored = opaque parchment, explored-but-out-of-sight = a translucent sepia wash (the remembered map),
 * in sight = clear. A one-sided blur (alpha = max(a, blur(a))) softens edges only towards explored ground, so
 * nothing unexplored ever shows through.
 */
const UNEXPLORED = 255;
const REMEMBERED = 105;
export const MASK_PPU = 3;
const BLUR = 3;

function mk(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** A parchment texture (with stains and faint ink flourishes) used for the unexplored map. */
function parchmentTile(seed: number): HTMLCanvasElement {
  const N = 384;
  const c = mk(N, N);
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  const n1 = perlin(seed);
  const n2 = perlin(seed + 1);
  const P = 6;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      // Tileable: blend the noise with its wrapped copies.
      const u = x / N;
      const v = y / N;
      const tile = (f: (a: number, b: number) => number, s: number) =>
        f(u * s, v * s) * (1 - u) * (1 - v) + f((u - 1) * s, v * s) * u * (1 - v) + f(u * s, (v - 1) * s) * (1 - u) * v + f((u - 1) * s, (v - 1) * s) * u * v;
      const a = tile(n1, P) * 0.6 + tile(n2, P * 4) * 0.4;
      const stain = Math.max(0, tile(n2, P / 2) - 0.25) * 1.6;
      const o = (y * N + x) * 4;
      img.data[o] = 226 + a * 18 - stain * 40;
      img.data[o + 1] = 210 + a * 16 - stain * 48;
      img.data[o + 2] = 168 + a * 14 - stain * 56;
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export class FogLayer {
  readonly mask: HTMLCanvasElement;
  private readonly maskImg: ImageData;
  /** Hex index under every mask pixel (−1 off the map). */
  private readonly lookup: Int32Array;
  private readonly alpha: Uint8Array;
  private readonly tmp: Uint8Array;
  readonly mw: number;
  readonly mh: number;
  readonly realms: HTMLCanvasElement;
  private readonly parchment: HTMLCanvasElement;
  private buffer: HTMLCanvasElement | null = null;
  private pattern: CanvasPattern | null = null;
  private lastFog = -1;
  private bufferKey = '';

  constructor(
    private readonly w: WorldData,
    field: TerrainField,
  ) {
    const ew = w.width + 0.5;
    const eh = (w.height - 1) * ROW_H + 2 * HEX_R;
    this.mw = Math.ceil(ew * MASK_PPU);
    this.mh = Math.ceil(eh * MASK_PPU);
    this.mask = mk(this.mw, this.mh);
    this.maskImg = this.mask.getContext('2d')!.createImageData(this.mw, this.mh);
    this.lookup = new Int32Array(this.mw * this.mh);
    for (let py = 0; py < this.mh; py++) {
      const wy = -HEX_R + (py + 0.5) / MASK_PPU;
      for (let px = 0; px < this.mw; px++) this.lookup[py * this.mw + px] = field.tileAt(-0.5 + (px + 0.5) / MASK_PPU, wy);
    }
    this.alpha = new Uint8Array(this.mw * this.mh);
    this.tmp = new Uint8Array(this.mw * this.mh);
    this.parchment = parchmentTile(w.seed % 1000);
    this.realms = this.paintRealms();
  }

  /** Political colours, painted through the same warped lookup as the fog so borders follow the land. */
  private paintRealms(): HTMLCanvasElement {
    const w = this.w;
    const c = mk(this.mw, this.mh);
    const g = c.getContext('2d')!;
    const img = g.createImageData(this.mw, this.mh);
    const rgb = w.realms.map((r) => [parseInt(r.color.slice(1, 3), 16), parseInt(r.color.slice(3, 5), 16), parseInt(r.color.slice(5, 7), 16)]);
    for (let i = 0; i < this.lookup.length; i++) {
      const t = this.lookup[i];
      if (t < 0) continue;
      const k = w.realm[t];
      if (k < 0 || w.biome[t] <= 2) continue;
      img.data[i * 4] = rgb[k][0];
      img.data[i * 4 + 1] = rgb[k][1];
      img.data[i * 4 + 2] = rgb[k][2];
      img.data[i * 4 + 3] = 150;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /** Force a mask rebuild on the next update (a new renderer took over). */
  invalidate(): void {
    this.lastFog = -1;
  }

  /** Rebuild the mask from the explored/visible state (only when it changed). */
  update(explored: Uint8Array, visible: Uint8Array, fogVersion: number): void {
    if (fogVersion === this.lastFog) return;
    this.lastFog = fogVersion;
    const { mw, mh, lookup, alpha, tmp } = this;
    const n = mw * mh;
    for (let i = 0; i < n; i++) {
      const t = lookup[i];
      alpha[i] = t < 0 ? UNEXPLORED : visible[t] ? 0 : explored[t] ? REMEMBERED : UNEXPLORED;
    }
    // Separable box blur into tmp, then keep the larger of blurred and original.
    const r = BLUR;
    const win = 2 * r + 1;
    for (let y = 0; y < mh; y++) {
      const row = y * mw;
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += alpha[row + Math.min(mw - 1, Math.max(0, x))];
      for (let x = 0; x < mw; x++) {
        tmp[row + x] = sum / win;
        sum += alpha[row + Math.min(mw - 1, x + r + 1)] - alpha[row + Math.max(0, x - r)];
      }
    }
    const d = this.maskImg.data;
    for (let x = 0; x < mw; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[Math.min(mh - 1, Math.max(0, y)) * mw + x];
      for (let y = 0; y < mh; y++) {
        const i = y * mw + x;
        const b = sum / win;
        d[i * 4 + 3] = alpha[i] > b ? alpha[i] : b;
        sum += tmp[Math.min(mh - 1, y + r + 1) * mw + x] - tmp[Math.max(0, y - r) * mw + x];
      }
    }
    this.mask.getContext('2d')!.putImageData(this.maskImg, 0, 0);
  }

  /** Screen rectangle of the fog mask (the world extent). */
  private maskRect(cam: Camera): { x: number; y: number; w: number; h: number } {
    const tl = cam.toScreen(-0.5, -HEX_R);
    const k = cam.zoom / MASK_PPU;
    return { x: tl.x, y: tl.y, w: this.mw * k, h: this.mh * k };
  }

  drawRealms(c: CanvasRenderingContext2D, cam: Camera, alpha: number): void {
    if (alpha <= 0.01) return;
    const r = this.maskRect(cam);
    c.save();
    c.globalAlpha = alpha;
    c.imageSmoothingEnabled = true;
    c.drawImage(this.realms, r.x, r.y, r.w, r.h);
    c.restore();
  }

  /**
   * Composite the parchment fog over the map. The composed fog is cached until the camera, viewport or fog
   * change, and built at half resolution (it is soft anyway), so idle frames cost one drawImage.
   */
  draw(c: CanvasRenderingContext2D, cam: Camera, dpr: number): void {
    const scale = dpr * 0.5;
    const vw = Math.ceil(cam.view.width * scale);
    const vh = Math.ceil(cam.view.height * scale);
    const key = `${cam.x},${cam.y},${cam.zoom},${vw},${vh},${this.lastFog}`;
    if (!this.buffer || this.buffer.width !== vw || this.buffer.height !== vh) {
      this.buffer = mk(vw, vh);
      this.pattern = null;
      this.bufferKey = '';
    }
    if (key !== this.bufferKey) {
      this.bufferKey = key;
      const b = this.buffer.getContext('2d')!;
      b.setTransform(1, 0, 0, 1, 0, 0);
      // Parchment, anchored to the world so it doesn't swim when panning: one tile = 18 hexes.
      this.pattern ??= b.createPattern(this.parchment, 'repeat');
      const k = (cam.zoom * scale * 18) / this.parchment.width;
      const origin = cam.toScreen(0, 0);
      this.pattern!.setTransform(new DOMMatrix([k, 0, 0, k, origin.x * scale, origin.y * scale]));
      this.composite(b, this.maskRect(cam), scale, vw, vh);
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = true;
    c.drawImage(this.buffer, 0, 0, Math.ceil(cam.view.width * dpr), Math.ceil(cam.view.height * dpr));
    c.restore();
  }

  private composite(b: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, dpr: number, vw: number, vh: number): void {
    // Redo cleanly: parchment fill, then keep it only where the mask says.
    b.globalCompositeOperation = 'source-over';
    b.clearRect(0, 0, vw, vh);
    b.fillStyle = this.pattern!;
    b.fillRect(0, 0, vw, vh);
    b.globalCompositeOperation = 'destination-in';
    b.imageSmoothingEnabled = true;
    b.imageSmoothingQuality = 'high';
    b.drawImage(this.mask, r.x * dpr, r.y * dpr, r.w * dpr, r.h * dpr);
    b.globalCompositeOperation = 'source-over';
  }
}
