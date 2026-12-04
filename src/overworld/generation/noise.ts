import { Rng } from '../world/rng';

/** A seeded 2D noise function returning roughly −1…1. */
export type Noise2 = (x: number, y: number) => number;

const GRAD: [number, number][] = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  return [Math.cos(a), Math.sin(a)];
});

/** Classic gradient (Perlin) noise with a seeded permutation table. */
export function perlin(seed: number): Noise2 {
  const rng = new Rng(seed);
  const p = new Uint8Array(512);
  const base = rng.shuffle(Array.from({ length: 256 }, (_, i) => i));
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const gx = new Float32Array(512);
  const gy = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    const g = GRAD[p[i] & 15];
    gx[i] = g[0];
    gy[i] = g[1];
  }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xf = Math.floor(x);
    const yf = Math.floor(y);
    const X = xf & 255;
    const Y = yf & 255;
    const dx = x - xf;
    const dy = y - yf;
    const aa = p[p[X] + Y];
    const ab = p[p[X] + Y + 1];
    const ba = p[p[X + 1] + Y];
    const bb = p[p[X + 1] + Y + 1];
    const n00 = gx[aa] * dx + gy[aa] * dy;
    const n10 = gx[ba] * (dx - 1) + gy[ba] * dy;
    const n01 = gx[ab] * dx + gy[ab] * (dy - 1);
    const n11 = gx[bb] * (dx - 1) + gy[bb] * (dy - 1);
    const u = fade(dx);
    const v = fade(dy);
    const nx0 = n00 + u * (n10 - n00);
    const nx1 = n01 + u * (n11 - n01);
    return (nx0 + v * (nx1 - nx0)) * 1.41;
  };
}

/** Fractal sum of octaves, normalised to roughly −1…1. */
export function fbm(n: Noise2, x: number, y: number, octaves = 5, lacunarity = 2, gain = 0.5): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += n(x * f + o * 17.3, y * f - o * 9.1) * amp;
    norm += amp;
    amp *= gain;
    f *= lacunarity;
  }
  return sum / norm;
}

/** Ridged multifractal: sharp crests where the noise crosses zero – mountain ranges. 0…1. */
export function ridged(n: Noise2, x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  let prev = 1;
  for (let o = 0; o < octaves; o++) {
    let r = 1 - Math.abs(n(x * f + o * 31.7, y * f + o * 7.7));
    r *= r;
    sum += r * amp * prev;
    prev = r;
    amp *= 0.5;
    f *= 2.1;
  }
  return sum;
}

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
