import { BIOMES, type Biome } from '../world/biomes';
import { tileX, tileY } from '../world/hex';
import { hash32 } from '../world/rng';
import { dayOf, hourOfDay, type WorldData } from '../world/types';

/**
 * Weather: deterministic from the seed, the day (in six-hour spells) and the region (64-hex cells), so it is the
 * same after a reload and changes as you travel. Climate follows the biome: snow in the north, dust in the deserts,
 * ash falling over the blighted lands, mist in the marshes and dark woods.
 */
export type WeatherKind = 'clear' | 'overcast' | 'rain' | 'storm' | 'snow' | 'mist' | 'dust' | 'ash';

export interface Weather {
  kind: WeatherKind;
  /** 0–1. */
  intensity: number;
  label: string;
  /** Hexes of sight lost. */
  sightPenalty: number;
}

type Climate = 'temperate' | 'cold' | 'dry' | 'blight' | 'murk' | 'sea';

function climateOf(b: Biome, temperature: number): Climate {
  if (b === 'ashland') return 'blight';
  if (b === 'desert' || b === 'badlands' || b === 'steppe') return temperature > 0.6 ? 'dry' : 'temperate';
  if (b === 'marsh' || b === 'darkwood') return 'murk';
  if (b === 'ocean' || b === 'sea') return 'sea';
  if (temperature < 0.28 || b === 'glacier' || b === 'tundra' || b === 'peaks') return 'cold';
  return 'temperate';
}

const TABLE: Record<Climate, [WeatherKind, number][]> = {
  temperate: [
    ['clear', 45],
    ['overcast', 22],
    ['rain', 20],
    ['storm', 5],
    ['mist', 8],
  ],
  cold: [
    ['clear', 40],
    ['overcast', 20],
    ['snow', 35],
    ['storm', 5],
  ],
  dry: [
    ['clear', 70],
    ['dust', 25],
    ['overcast', 5],
  ],
  blight: [
    ['ash', 65],
    ['overcast', 25],
    ['storm', 10],
  ],
  murk: [
    ['mist', 45],
    ['overcast', 25],
    ['rain', 25],
    ['clear', 5],
  ],
  sea: [
    ['clear', 45],
    ['overcast', 25],
    ['rain', 20],
    ['storm', 10],
  ],
};

const LABELS: Record<WeatherKind, string> = {
  clear: 'Clear skies',
  overcast: 'Overcast',
  rain: 'Rain',
  storm: 'Storm',
  snow: 'Snowfall',
  mist: 'Mist',
  dust: 'Dust storm',
  ash: 'Falling ash',
};

const PENALTY: Partial<Record<WeatherKind, number>> = { storm: 1, snow: 1, mist: 1, dust: 1 };

export function weatherAt(w: WorldData, time: number, tile: number): Weather {
  const spell = dayOf(time) * 4 + Math.floor(hourOfDay(time) / 6);
  const cell = hash32(Math.floor(tileX(w, tile) / 64), Math.floor(tileY(w, tile) / 64));
  const h = hash32(w.seed, spell, cell);
  const climate = climateOf(BIOMES[w.biome[tile]], w.temperature[tile]);
  const table = TABLE[climate];
  const total = table.reduce((s, [, x]) => s + x, 0);
  let r = (h % 1000) / 1000 * total;
  let kind: WeatherKind = 'clear';
  for (const [k, x] of table) {
    r -= x;
    if (r < 0) {
      kind = k;
      break;
    }
  }
  // Mist burns off by midday.
  const hour = hourOfDay(time);
  if (kind === 'mist' && hour > 11 && hour < 17 && climate !== 'murk') kind = 'overcast';
  const intensity = 0.5 + ((h >>> 12) % 100) / 200;
  return { kind, intensity, label: LABELS[kind], sightPenalty: PENALTY[kind] && intensity > 0.6 ? PENALTY[kind]! : 0 };
}
