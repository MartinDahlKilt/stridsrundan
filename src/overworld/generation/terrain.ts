import { BIOME_INDEX as BI, type Biome } from '../world/biomes';
import { centreOf, type Dims } from '../world/hex';
import { Rng, hash32 } from '../world/rng';
import { SEA_LEVEL } from '../world/types';
import { MinHeap } from './heap';
import { clamp01, fbm, perlin, ridged, smoothstep } from './noise';

/**
 * Physical geography: elevation (continents, mountain ranges, archipelagos), climate (temperature by latitude and
 * height, moisture from noise, coasts and rivers), drainage (priority-flood so every river reaches the sea, lakes in
 * basins) and the biome of every tile. North is cold, the south is hot and dry.
 */
export interface Terrain {
  elevation: Float32Array;
  moisture: Float32Array;
  temperature: Float32Array;
  biome: Uint8Array;
  riverTo: Int32Array;
  riverFlow: Float32Array;
  riverMinor: number;
  riverMajor: number;
}

/** Fraction of the map that is land. */
const LAND_FRACTION = 0.46;

export function generateTerrain(d: Dims, seed: number, nb: Int32Array): Terrain {
  const n = d.width * d.height;
  const rng = new Rng(hash32(seed, 1));
  const nElev = perlin(hash32(seed, 11));
  const nRidge = perlin(hash32(seed, 12));
  const nRange = perlin(hash32(seed, 13));
  const nArch = perlin(hash32(seed, 14));
  const nIsle = perlin(hash32(seed, 15));
  const nTemp = perlin(hash32(seed, 16));
  const nMoist = perlin(hash32(seed, 17));
  const nWarp = perlin(hash32(seed, 18));

  // Continents: a few large ellipses somewhere in the middle of the map.
  const conts = Array.from({ length: rng.int(3, 5) }, () => ({
    u: rng.range(0.2, 0.8),
    v: rng.range(0.2, 0.8),
    rx: rng.range(0.14, 0.28),
    ry: rng.range(0.16, 0.32),
    a: rng.range(0, Math.PI),
  }));
  const H = d.height * (Math.sqrt(3) / 2);

  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = centreOf(d, i);
    const u = c.x / d.width;
    const v = c.y / H;
    // Isotropic noise coordinates (world units scaled so the map is ~4 noise cells across).
    const nx = (c.x / d.width) * 4;
    const ny = (c.y / d.width) * 4;
    const wx = nx + fbm(nWarp, nx * 0.7, ny * 0.7, 4) * 0.9;
    const wy = ny + fbm(nWarp, nx * 0.7 + 40, ny * 0.7 + 40, 4) * 0.9;

    let cont = 0;
    for (const k of conts) {
      const du = u + (wx - nx) * 0.08 - k.u;
      const dv = v + (wy - ny) * 0.08 - k.v;
      const x = (du * Math.cos(k.a) + dv * Math.sin(k.a)) / k.rx;
      const y = (-du * Math.sin(k.a) + dv * Math.cos(k.a)) / k.ry;
      cont = Math.max(cont, 1 - (x * x + y * y));
    }
    cont = Math.max(-0.6, cont);
    // Elliptical falloff towards the map edge, warped so the outer coast doesn't trace the frame.
    const ru = (u - 0.5) / 0.5 + (wx - nx) * 0.12;
    const rv = (v - 0.5) / 0.5 + (wy - ny) * 0.12;
    const border = Math.min(u, 1 - u, v, 1 - v);
    const falloff = Math.max(smoothstep(0.72, 1.08, Math.sqrt(ru * ru * 0.8 + rv * rv * 0.8)), 1 - smoothstep(0, 0.05, border));

    let e = 0.42 * cont + 0.75 * (fbm(nElev, wx * 1.5, wy * 1.5, 6) * 0.5 + 0.5) - 0.9 * falloff;
    // Mountain ranges: ridged noise where a slow "tectonic" field allows it.
    const rangeMask = smoothstep(-0.2, 0.2, fbm(nRange, nx * 0.5, ny * 0.5, 3));
    const ridge = ridged(nRidge, wx * 1.2, wy * 1.2, 5);
    e += ridge * ridge * ridge * rangeMask * 2.2 * smoothstep(0.32, 0.6, e);
    // Archipelagos: small high-frequency bumps in some stretches of sea.
    const arch = smoothstep(0.1, 0.4, fbm(nArch, nx * 0.6 + 9, ny * 0.6 - 3, 3));
    const isle = Math.max(0, fbm(nIsle, nx * 4, ny * 4, 3) - 0.08);
    e += isle * arch * 2.2 * (1 - 0.55 * falloff);
    raw[i] = e;
  }

  // Sea level by percentile, then remap so SEA_LEVEL is the coast and 1 the highest peak.
  const sorted = Float32Array.from(raw).sort();
  const sl = sorted[Math.floor(n * (1 - LAND_FRACTION))];
  const lo = sorted[0];
  const hi = sorted[n - 1];
  const elevation = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const e = raw[i];
    elevation[i] = e < sl ? (SEA_LEVEL * (e - lo)) / (sl - lo) : SEA_LEVEL + ((1 - SEA_LEVEL) * (e - sl)) / (hi - sl);
  }
  // Gentle redistribution of land heights: most land low, mountains rare.
  for (let i = 0; i < n; i++) {
    if (elevation[i] >= SEA_LEVEL) {
      const t = (elevation[i] - SEA_LEVEL) / (1 - SEA_LEVEL);
      elevation[i] = SEA_LEVEL + (1 - SEA_LEVEL) * Math.pow(t, 1.25);
    }
  }

  // Relief classes by percentile of land height, so every world gets a similar share of hills and mountains.
  const land = Array.from(elevation).filter((e) => e >= SEA_LEVEL).sort((a, b) => a - b);
  const q = (f: number) => land[Math.min(land.length - 1, Math.floor(land.length * f))] ?? 1;
  const PEAK = q(0.985);
  const MOUNT = q(0.93);
  const HILL = q(0.82);

  // Climate.
  const temperature = new Float32Array(n);
  const moisture = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = centreOf(d, i);
    const v = c.y / H;
    const nx = (c.x / d.width) * 4;
    const ny = (c.y / d.width) * 4;
    const e = elevation[i];
    temperature[i] = clamp01(0.06 + 0.86 * v + fbm(nTemp, nx * 0.7, ny * 0.7, 3) * 0.16 - Math.max(0, e - HILL) * 1.6);
    moisture[i] = 0.52 + 0.5 * fbm(nMoist, nx * 0.9, ny * 0.9, 4) - 0.32 * smoothstep(0.62, 0.95, v);
  }

  // Moisture from the sea: distance (in hexes) to open water.
  const dist = new Int32Array(n).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < n; i++)
    if (elevation[i] < SEA_LEVEL) {
      dist[i] = 0;
      queue.push(i);
    }
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h];
    for (let k = 0; k < 6; k++) {
      const j = nb[i * 6 + k];
      if (j >= 0 && dist[j] < 0) {
        dist[j] = dist[i] + 1;
        queue.push(j);
      }
    }
  }
  for (let i = 0; i < n; i++) if (dist[i] > 0) moisture[i] += 0.22 * Math.exp(-dist[i] / 6);

  // --- Drainage: priority-flood from the sea and the map edge. -------------------------------------------
  // Flow runs over a slightly perturbed surface so rivers meander instead of running in straight lines.
  const nFlow = perlin(hash32(seed, 20));
  const flowElev = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = centreOf(d, i);
    flowElev[i] = elevation[i] + (elevation[i] >= SEA_LEVEL ? 0.035 * fbm(nFlow, c.x * 0.18, c.y * 0.18, 3) : 0);
  }
  const filled = new Float32Array(n);
  const down = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const order: number[] = [];
  const heap = new MinHeap();
  for (let i = 0; i < n; i++) {
    const x = i % d.width;
    const y = (i / d.width) | 0;
    if (elevation[i] < SEA_LEVEL || x === 0 || y === 0 || x === d.width - 1 || y === d.height - 1) {
      filled[i] = flowElev[i];
      done[i] = 1;
      heap.push(i, filled[i]);
    }
  }
  while (heap.size) {
    const i = heap.pop();
    order.push(i);
    for (let k = 0; k < 6; k++) {
      const j = nb[i * 6 + k];
      if (j < 0 || done[j]) continue;
      done[j] = 1;
      filled[j] = Math.max(flowElev[j], filled[i] + 1e-5);
      down[j] = i;
      heap.push(j, filled[j]);
    }
  }
  // Lakes: basins filled noticeably above the ground.
  const lake = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (elevation[i] >= SEA_LEVEL && filled[i] - flowElev[i] > 0.02) lake[i] = 1;

  // Flow accumulation, from the highest (last flooded) tile down.
  const flow = new Float32Array(n);
  for (let o = order.length - 1; o >= 0; o--) {
    const i = order[o];
    if (elevation[i] < SEA_LEVEL) continue;
    flow[i] += 0.4 + Math.max(0, moisture[i]);
    if (down[i] >= 0) flow[down[i]] += flow[i];
  }
  const landCount = order.filter((i) => elevation[i] >= SEA_LEVEL).length;
  const riverMinor = Math.max(20, landCount / 220);
  const riverMajor = riverMinor * 4;
  const riverTo = new Int32Array(n).fill(-1);
  const riverFlow = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (elevation[i] >= SEA_LEVEL && !lake[i] && flow[i] >= riverMinor && down[i] >= 0) {
      riverTo[i] = down[i];
      riverFlow[i] = flow[i];
    }
  }
  // Rivers and lakes water their banks.
  for (let i = 0; i < n; i++) {
    if (riverFlow[i] || lake[i]) {
      moisture[i] += 0.12;
      for (let k = 0; k < 6; k++) {
        const j = nb[i * 6 + k];
        if (j >= 0) moisture[j] += 0.08;
      }
    }
  }

  // --- Biomes ---------------------------------------------------------------------------------------------
  const nBeach = perlin(hash32(seed, 19));
  const biome = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const e = elevation[i];
    const t = temperature[i];
    const m = moisture[i];
    let b: Biome;
    if (e < SEA_LEVEL) b = e < SEA_LEVEL - 0.045 ? 'ocean' : 'sea';
    else if (lake[i]) b = 'lake';
    else if (e > PEAK) b = 'peaks';
    else if (e > MOUNT) b = t < 0.1 ? 'glacier' : 'mountains';
    else if (t < 0.12) b = e > HILL ? 'glacier' : 'tundra';
    else if (t < 0.24) b = m > 0.5 ? 'taiga' : e > HILL ? 'hills' : 'tundra';
    else if (e > HILL) b = m > 0.72 && t < 0.6 ? 'forest' : t > 0.72 && m < 0.4 ? 'badlands' : 'hills';
    else if (t > 0.74) b = m < 0.34 ? 'desert' : m < 0.46 ? (e > 0.5 ? 'badlands' : 'steppe') : m > 0.75 ? 'forest' : 'grassland';
    else if (m > 0.78 && e < 0.47) b = 'marsh';
    else if (m > 0.62) b = t < 0.34 ? 'taiga' : 'forest';
    else if (m > 0.36) b = 'grassland';
    else b = 'steppe';
    biome[i] = BI[b];
  }
  // Beaches on low, warm-enough coasts.
  for (let i = 0; i < n; i++) {
    if (elevation[i] < SEA_LEVEL || elevation[i] > SEA_LEVEL + 0.05 || temperature[i] < 0.3 || lake[i]) continue;
    const b = biome[i];
    if (b !== BI.grassland && b !== BI.steppe && b !== BI.desert) continue;
    let coast = false;
    for (let k = 0; k < 6; k++) {
      const j = nb[i * 6 + k];
      if (j >= 0 && (biome[j] === BI.sea || biome[j] === BI.ocean)) coast = true;
    }
    const c = centreOf(d, i);
    if (coast && nBeach(c.x * 0.15, c.y * 0.15) > -0.1) biome[i] = BI.beach;
  }
  return { elevation, moisture, temperature, biome, riverTo, riverFlow, riverMinor, riverMajor };
}

/** Connected land masses (−1 for water). */
export function landmasses(d: Dims, biome: Uint8Array, nb: Int32Array): { id: Int32Array; sizes: number[] } {
  const n = d.width * d.height;
  const id = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  const water = (i: number) => biome[i] <= BI.lake;
  for (let s = 0; s < n; s++) {
    if (id[s] >= 0 || water(s)) continue;
    const k = sizes.length;
    let size = 0;
    const stack = [s];
    id[s] = k;
    while (stack.length) {
      const i = stack.pop()!;
      size++;
      for (let q = 0; q < 6; q++) {
        const j = nb[i * 6 + q];
        if (j >= 0 && id[j] < 0 && !water(j)) {
          id[j] = k;
          stack.push(j);
        }
      }
    }
    sizes.push(size);
  }
  return { id, sizes };
}
