import { DEFAULT_SETTINGS, SAVE_VERSION, newGame, type GameState } from "./core/state";

export const SAVE_KEY = "touch-grass-town/save";

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32) >>> 0;
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Load a save, filling missing fields from defaults (SAV-2) and surviving corruption (SAV-3). */
export function deserialize(json: string | null, now: number): GameState {
  let raw: unknown;
  try {
    raw = json === null ? null : JSON.parse(json);
  } catch {
    raw = null;
  }
  if (!isObject(raw)) return newGame(now, randomSeed());
  const base = newGame(now, typeof raw.rng === "number" ? raw.rng : randomSeed());
  const merged: GameState = { ...base, ...(raw as Partial<GameState>) };
  merged.res = { ...base.res, ...(isObject(raw.res) ? raw.res : {}) };
  merged.buildings = { ...base.buildings, ...(isObject(raw.buildings) ? raw.buildings : {}) };
  merged.timer = { ...base.timer, ...(isObject(raw.timer) ? raw.timer : {}) };
  merged.settings = { ...DEFAULT_SETTINGS, ...(isObject(raw.settings) ? raw.settings : {}) };
  for (const key of ["buildOrder", "frozen", "damaged", "grassHashes", "log"] as const) {
    if (!Array.isArray(merged[key]))
      (merged as unknown as Record<string, unknown>)[key] = base[key];
  }
  merged.version = SAVE_VERSION;
  return merged;
}

export function loadFromStorage(now: number): GameState {
  try {
    return deserialize(localStorage.getItem(SAVE_KEY), now);
  } catch {
    return deserialize(null, now);
  }
}

export function saveToStorage(s: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, serialize(s));
  } catch {
    /* storage full or blocked: keep playing */
  }
}
