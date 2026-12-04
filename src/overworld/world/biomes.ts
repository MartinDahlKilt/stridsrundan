import type { MapPreset } from '../../engine/terrain';

/**
 * Biomes. Stored per tile as an index into BIOMES (a Uint8Array), so the order here is part of the world format –
 * add new biomes at the end.
 */
export const BIOMES = [
  'ocean',
  'sea',
  'lake',
  'beach',
  'grassland',
  'steppe',
  'forest',
  'elderwood',
  'darkwood',
  'taiga',
  'marsh',
  'hills',
  'mountains',
  'peaks',
  'tundra',
  'glacier',
  'desert',
  'badlands',
  'ashland',
] as const;

export type Biome = (typeof BIOMES)[number];
export const BIOME_INDEX = Object.fromEntries(BIOMES.map((b, i) => [b, i])) as Record<Biome, number>;

export type Rgb = [number, number, number];

export interface BiomeDef {
  id: Biome;
  name: string;
  water: boolean;
  /** Hours to cross one hex on foot; null = impassable on foot. */
  cost: number | null;
  /** Hours per hex by ship (water only). */
  sailCost?: number;
  /** How tall the terrain stands for line of sight: 0 open, 1 canopy, 2 hills, 3 mountains, 4 high peaks. */
  height: number;
  /** Random-encounter weight per hex travelled. */
  danger: number;
  /** Painted ground colour and a second colour the texture drifts towards. */
  color: Rgb;
  color2: Rgb;
  /** How much the fine texture varies the colour (0–1). */
  grain: number;
  /** Battlefield setting when a fight breaks out here. */
  battlefield: MapPreset;
  /** Flavour line shown when the party enters it. */
  flavour: string;
}

const B = (
  id: Biome,
  name: string,
  o: Partial<BiomeDef> & Pick<BiomeDef, 'color' | 'color2' | 'flavour'>,
): BiomeDef => ({
  id,
  name,
  water: false,
  cost: 2,
  height: 0,
  danger: 1,
  grain: 0.25,
  battlefield: 'field',
  ...o,
});

export const BIOME_DEFS: Record<Biome, BiomeDef> = {
  ocean: B('ocean', 'Open sea', { water: true, cost: null, sailCost: 1.2, danger: 0.2, color: [28, 52, 78], color2: [38, 66, 92], grain: 0.12, flavour: 'Grey swells roll beneath the keel.' }),
  sea: B('sea', 'Coastal waters', { water: true, cost: null, sailCost: 1, danger: 0.2, color: [58, 98, 116], color2: [74, 116, 128], grain: 0.12, flavour: 'Gulls wheel over the shallows.' }),
  lake: B('lake', 'Lake', { water: true, cost: null, sailCost: 1, danger: 0.1, color: [60, 102, 120], color2: [72, 116, 126], grain: 0.1, flavour: 'Still water mirrors the sky.' }),
  beach: B('beach', 'Strand', { cost: 2, danger: 0.5, color: [208, 190, 140], color2: [190, 170, 120], grain: 0.18, flavour: 'Salt wind and wet sand underfoot.' }),
  grassland: B('grassland', 'Grassland', { cost: 2, danger: 0.6, color: [106, 128, 68], color2: [134, 138, 80], flavour: 'Wide grasslands ripple to the horizon.' }),
  steppe: B('steppe', 'Dry steppe', { cost: 2, danger: 0.8, color: [156, 148, 92], color2: [172, 156, 100], flavour: 'Sere grass hisses in the wind.' }),
  forest: B('forest', 'Forest', { cost: 3, height: 1, danger: 1, color: [58, 90, 48], color2: [74, 100, 52], battlefield: 'forest', flavour: 'Oak and beech close in overhead.' }),
  elderwood: B('elderwood', 'Elder forest', { cost: 3, height: 1, danger: 0.4, color: [70, 106, 68], color2: [110, 130, 86], battlefield: 'forest', flavour: 'Ancient silver-barked trees; the air hums with old songs.' }),
  darkwood: B('darkwood', 'Dark forest', { cost: 4, height: 1, danger: 2, color: [34, 48, 38], color2: [46, 52, 44], battlefield: 'forest', flavour: 'Black boughs choke the light. Something watches.' }),
  taiga: B('taiga', 'Pine forest', { cost: 3, height: 1, danger: 1, color: [50, 76, 62], color2: [62, 84, 66], battlefield: 'forest', flavour: 'Resin-scented pines march up the slopes.' }),
  marsh: B('marsh', 'Marsh', { cost: 4, danger: 1.3, color: [84, 100, 72], color2: [70, 92, 80], grain: 0.35, flavour: 'Reeds, sucking mud and will-o’-wisps.' }),
  hills: B('hills', 'Hills', { cost: 3, height: 2, danger: 1.2, color: [128, 124, 80], color2: [112, 114, 72], flavour: 'Rolling downs crowned with old cairns.' }),
  mountains: B('mountains', 'Mountains', { cost: 6, height: 3, danger: 1.4, color: [118, 110, 98], color2: [96, 92, 86], grain: 0.35, flavour: 'Scree, wind, and narrow goat paths.' }),
  peaks: B('peaks', 'High peaks', { cost: null, height: 4, danger: 0, color: [196, 198, 204], color2: [160, 162, 170], grain: 0.3, flavour: 'Impassable ice and stone.' }),
  tundra: B('tundra', 'Tundra', { cost: 3, danger: 0.8, color: [160, 164, 150], color2: [140, 146, 128], flavour: 'Frozen moss and a sky like iron.' }),
  glacier: B('glacier', 'Ice field', { cost: 5, danger: 0.6, color: [226, 232, 238], color2: [200, 212, 222], grain: 0.15, flavour: 'Blinding white ice groans underfoot.' }),
  desert: B('desert', 'Desert', { cost: 3, danger: 0.9, color: [218, 186, 126], color2: [204, 168, 108], grain: 0.2, flavour: 'Dunes shimmer under a white sun.' }),
  badlands: B('badlands', 'Badlands', { cost: 4, height: 1, danger: 1.4, color: [166, 100, 64], color2: [140, 84, 56], grain: 0.35, flavour: 'Red mesas and dry gullies.' }),
  ashland: B('ashland', 'Blighted waste', { cost: 3, danger: 2, color: [70, 62, 58], color2: [92, 70, 60], grain: 0.4, flavour: 'Ash drifts like snow; the ground is warm and cracked.' }),
};

export const biomeDef = (index: number): BiomeDef => BIOME_DEFS[BIOMES[index]];
export const isWaterIndex = (index: number) => index <= 2;
export const FOREST_BIOMES: ReadonlySet<Biome> = new Set(['forest', 'elderwood', 'darkwood', 'taiga']);
