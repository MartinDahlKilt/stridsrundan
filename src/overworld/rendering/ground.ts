import { perlin } from '../generation/noise';
import { BIOMES, BIOME_DEFS, BIOME_INDEX } from '../world/biomes';
import { ROW_H, centreOf } from '../world/hex';
import { hash32 } from '../world/rng';
import { SEA_LEVEL, type WorldData } from '../world/types';

/**
 * Painted ground. Every pixel looks up its hex through a domain warp, so biome edges and coastlines are organic
 * instead of hexagonal; the colour is shaded by a continuous elevation field (hill-shading from the north-west,
 * water darkening with depth), given a fine grain, and coastlines are inked like an old map.
 *
 * Writes RGBA into a plain buffer – no DOM – so it can run anywhere (and be tested in Node).
 */
export class TerrainField {
  readonly rgb: Float32Array;
  private readonly water: Uint8Array;
  private readonly lake: Uint8Array;
  private readonly warpA;
  private readonly warpB;
  private readonly grain;

  constructor(readonly w: WorldData) {
    const n = w.width * w.height;
    this.rgb = new Float32Array(n * 3);
    this.water = new Uint8Array(n);
    this.lake = new Uint8Array(n);
    const tint = perlin(hash32(w.seed, 301));
    for (let i = 0; i < n; i++) {
      const b = BIOMES[w.biome[i]];
      const def = BIOME_DEFS[b];
      const c = centreOf(w, i);
      let t = 0.5 + 0.5 * tint(c.x * 0.13, c.y * 0.13);
      if (b === 'grassland') t = Math.min(1, Math.max(0, t * 0.6 + (0.75 - w.moisture[i]) * 0.9));
      for (let k = 0; k < 3; k++) this.rgb[i * 3 + k] = def.color[k] + (def.color2[k] - def.color[k]) * t;
      // Cold lands are paler, hot ones warmer.
      const cold = Math.max(0, 0.3 - w.temperature[i]) * 0.6;
      if (!def.water && cold > 0) for (let k = 0; k < 3; k++) this.rgb[i * 3 + k] += (215 - this.rgb[i * 3 + k]) * cold;
      this.water[i] = def.water ? 1 : 0;
      this.lake[i] = b === 'lake' ? 1 : 0;
    }
    this.warpA = perlin(hash32(w.seed, 302));
    this.warpB = perlin(hash32(w.seed, 303));
    this.grain = perlin(hash32(w.seed, 304));
  }

  /** Elevation at a world point, interpolated between hex centres. */
  elevationAt(wx: number, wy: number): number {
    const w = this.w;
    const E = w.elevation;
    const fy = wy / ROW_H;
    let r0 = Math.floor(fy);
    const ty = fy - r0;
    if (r0 < 0) r0 = 0;
    const row = (r: number) => {
      const rr = r >= w.height ? w.height - 1 : r;
      const fx = wx - (rr & 1 ? 0.5 : 0);
      let c0 = Math.floor(fx);
      const tx = fx - c0;
      if (c0 < 0) c0 = 0;
      const c1 = c0 + 1 >= w.width ? w.width - 1 : c0 + 1;
      if (c0 >= w.width) c0 = w.width - 1;
      const base = rr * w.width;
      return E[base + c0] + (E[base + c1] - E[base + c0]) * tx;
    };
    const a = row(r0);
    const b = row(r0 + 1);
    return a + (b - a) * ty;
  }

  /** The tile whose ground is painted at a world point (same warp as `paint`, without the jitter). −1 off the map. */
  tileAt(wx: number, wy: number): number {
    const qx = wx + this.warpA(wx * 0.55, wy * 0.55) * 0.3 + this.warpB(wx * 2.2, wy * 2.2) * 0.17;
    const qy = wy + this.warpA(wx * 0.55 + 31.7, wy * 0.55 + 11.3) * 0.3 + this.warpB(wx * 2.2 + 5.5, wy * 2.2 + 9.1) * 0.17;
    const r = qy / ROW_H;
    const q = qx - r / 2;
    const s = -q - r;
    let rq = Math.round(q);
    let rr = Math.round(r);
    const rs = Math.round(s);
    const dq = Math.abs(rq - q);
    const dr = Math.abs(rr - r);
    const ds = Math.abs(rs - s);
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    const col = rq + (rr - (rr & 1)) / 2;
    return col < 0 || rr < 0 || col >= this.w.width || rr >= this.w.height ? -1 : rr * this.w.width + col;
  }

  /**
   * Paint `pw × ph` pixels covering the world rectangle starting at (x0, y0), `ppu` pixels per world unit, into
   * `out` (RGBA, length pw·ph·4).
   */
  paint(out: Uint8ClampedArray, pw: number, ph: number, x0: number, y0: number, ppu: number): void {
    const w = this.w;
    const W = w.width;
    const H = w.height;
    const rgb = this.rgb;
    const water = this.water;
    const lake = this.lake;
    const warpA = this.warpA;
    const warpB = this.warpB;
    const grain = this.grain;
    const biome = w.biome;
    const grainAmp = BIOMES.map((b) => BIOME_DEFS[b].grain);
    const mountains = BIOME_INDEX.mountains;
    const peaks = BIOME_INDEX.peaks;
    const prevRow = new Int8Array(pw).fill(-1);
    const fine = ppu >= 10;
    for (let py = 0; py < ph; py++) {
      const wy = y0 + (py + 0.5) / ppu;
      let left = -1;
      for (let px = 0; px < pw; px++) {
        const wx = x0 + (px + 0.5) / ppu;
        // Domain warp: two octaves.
        // Plus a little stable per-point jitter, which dithers biome edges into soft blends.
        const hj = Math.imul(Math.floor(wx * 48) * 73856093 ^ Math.floor(wy * 48) * 19349663, 0x9e3779b1);
        const jx = fine ? (((hj >>> 8) & 255) / 255 - 0.5) * 0.3 : 0;
        const jy = fine ? (((hj >>> 16) & 255) / 255 - 0.5) * 0.3 : 0;
        const qx = wx + warpA(wx * 0.55, wy * 0.55) * 0.3 + (fine ? warpB(wx * 2.2, wy * 2.2) * 0.17 + jx : 0);
        const qy = wy + warpA(wx * 0.55 + 31.7, wy * 0.55 + 11.3) * 0.3 + (fine ? warpB(wx * 2.2 + 5.5, wy * 2.2 + 9.1) * 0.17 + jy : 0);
        // Hex under the warped point (cube rounding, as in engine/grid.ts cellAt).
        const r = qy / ROW_H;
        const q = qx - r / 2;
        const s = -q - r;
        let rq = Math.round(q);
        let rr = Math.round(r);
        const rs = Math.round(s);
        const dq = Math.abs(rq - q);
        const dr = Math.abs(rr - r);
        const ds = Math.abs(rs - s);
        if (dq > dr && dq > ds) rq = -rr - rs;
        else if (dr > ds) rr = -rq - rs;
        const col = rq + (rr - (rr & 1)) / 2;
        const o = (py * pw + px) * 4;
        if (col < 0 || rr < 0 || col >= W || rr >= H) {
          out[o] = 22;
          out[o + 1] = 42;
          out[o + 2] = 66;
          out[o + 3] = 255;
          left = 1;
          prevRow[px] = 1;
          continue;
        }
        const t = rr * W + col;
        const isW = water[t];
        let cr: number;
        let cg: number;
        let cb: number;
        if (isW && !lake[t]) {
          const e = this.elevationAt(qx, qy);
          // Sea: colour by continuous depth – shallows near the coast, dark open water.
          const depth = Math.min(1, Math.max(0, (SEA_LEVEL + 0.02 - e) / 0.2));
          const d2 = depth * depth;
          cr = 84 - 62 * depth + 0 * d2;
          cg = 128 - 86 * depth;
          cb = 138 - 70 * depth;
        } else {
          cr = rgb[t * 3];
          cg = rgb[t * 3 + 1];
          cb = rgb[t * 3 + 2];
          if (!isW) {
            // Hill-shading: light from the north-west.
            const hs = this.elevationAt(qx + 0.35, qy + 0.35) - this.elevationAt(qx - 0.35, qy - 0.35);
            const bt = biome[t];
            const k = bt === mountains || bt === peaks ? 7 : 11;
            let light = hs * k;
            light = light < -0.38 ? -0.38 : light > 0.42 ? 0.42 : light;
            const m = 1 + light;
            cr *= m;
            cg *= m;
            cb *= m;
          }
        }
        // Grain.
        const g = grain(wx * 4.7, wy * 4.7) * 0.55 + (fine ? grain(wx * 13.1 + 7, wy * 13.1) * 0.45 : 0);
        const gm = 1 + g * grainAmp[biome[t]] * 0.55;
        cr *= gm;
        cg *= gm;
        cb *= gm;
        // Ink the coastline where land meets water.
        const wf = isW && !lake[t] ? 1 : isW ? 2 : 0;
        if ((left >= 0 && left !== wf && (left === 0 || wf === 0)) || (prevRow[px] >= 0 && prevRow[px] !== wf && (prevRow[px] === 0 || wf === 0))) {
          cr = cr * 0.35 + 52 * 0.65;
          cg = cg * 0.35 + 42 * 0.65;
          cb = cb * 0.35 + 30 * 0.65;
        }
        left = wf;
        prevRow[px] = wf;
        out[o] = cr;
        out[o + 1] = cg;
        out[o + 2] = cb;
        out[o + 3] = 255;
      }
    }
  }
}
