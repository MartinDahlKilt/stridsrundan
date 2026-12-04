import { WORLD_SIZES, type PartyState, type WorldState } from '../world/types';

/**
 * Saving the overworld. Only the play state is stored – the world itself is regenerated from the seed – so a save
 * is small (the fog-of-war bitmap is packed into base64). Saves go to localStorage under one key, autosaved after
 * every change; they can be exported to and imported from a JSON file.
 *
 * Storage is injectable (any object with getItem/setItem/removeItem), which keeps this testable without a browser.
 */
export const SAVE_KEY = 'stridsrundan.overworld.save';
export const SAVE_FORMAT = 'stridsrundan-overworld';
export const SAVE_VERSION = 2;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: string;
  state: Omit<WorldState, 'explored'> & { explored: string };
}

const defaultStorage = (): StorageLike | null => (typeof localStorage === 'undefined' ? null : localStorage);

// ---------------------------------------------------------------------------
// Bitmap packing
// ---------------------------------------------------------------------------

export function packBits(bits: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i]) bytes[i >> 3] |= 1 << (i & 7);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function unpackBits(b64: string, length: number): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    const byte = bin.charCodeAt(i >> 3);
    if (byte & (1 << (i & 7))) out[i] = 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Serialise / validate
// ---------------------------------------------------------------------------

export function serialise(state: WorldState): SaveFile {
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    state: { ...state, explored: packBits(state.explored) },
  };
}

export class SaveError extends Error {}

/** Parse and check a save (from storage or an imported file). Throws SaveError with a readable message. */
export function deserialise(text: string): WorldState {
  let data: SaveFile;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SaveError('The file is not valid JSON.');
  }
  if (!data || data.format !== SAVE_FORMAT) throw new SaveError('This is not a Stridsrundan overworld save.');
  if (data.version > SAVE_VERSION) throw new SaveError(`The save is from a newer version (${data.version}).`);
  const s = data.state;
  const size = WORLD_SIZES[s?.size];
  if (!size || typeof s.seed !== 'number') throw new SaveError('The save has no valid world seed or size.');
  const n = size.width * size.height;
  if (!s.party || typeof s.party.tile !== 'number' || s.party.tile < 0 || s.party.tile >= n || !Array.isArray(s.party.members))
    throw new SaveError('The save has no valid party.');
  const party: Partial<PartyState> = s.party;
  const stats: Partial<WorldState['stats']> = s.stats ?? {};
  const state: WorldState = {
    ...s,
    explored: unpackBits(s.explored ?? '', n),
    // Fields added after version 1 would get their defaults here.
    party: { prevTile: s.party.tile, waypoints: [], route: [], ...party } as PartyState,
    threats: s.threats ?? [],
    quests: s.quests ?? [],
    sites: s.sites ?? {},
    log: s.log ?? [],
    fallen: s.fallen ?? [],
    stats: { battlesWon: 0, battlesLost: 0, sitesCleared: 0, hexesTravelled: 0, evaded: 0, ...stats },
    encounter: s.encounter ?? null,
    camera: s.camera ?? null,
    gameOver: !!s.gameOver,
    nextId: s.nextId ?? 1,
    version: 2,
  };
  // Version 1 counted money in gold coins; it is silver coins (sm) now, as in the rules' price lists.
  if (data.version < 2) {
    state.party.gold *= 10;
    for (const q of state.quests) q.reward *= 10;
  }
  return state;
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

export function loadSave(storage: StorageLike | null = defaultStorage()): WorldState | null {
  const raw = storage?.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    return deserialise(raw);
  } catch (e) {
    console.warn('Overworld save could not be loaded:', e);
    return null;
  }
}

export function writeSave(state: WorldState, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(serialise(state)));
    return true;
  } catch (e) {
    console.warn('Overworld save failed:', e);
    return false;
  }
}

export function clearSave(storage: StorageLike | null = defaultStorage()): void {
  storage?.removeItem(SAVE_KEY);
}

export const exportSave = (state: WorldState): string => JSON.stringify(serialise(state), null, 1);

/** Offer the save as a file download (browser only). */
export function downloadSave(state: WorldState): void {
  const blob = new Blob([exportSave(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `overworld-${state.seed}-day${Math.floor((state.time + 8) / 24) + 1}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A debounced autosaver: call `touch()` after changes, `flush()` before leaving. */
export function autosaver(getState: () => WorldState | null, delayMs = 400, storage: StorageLike | null = defaultStorage()) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const s = getState();
    if (s) writeSave(s, storage);
  };
  return {
    touch() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    flush,
  };
}
