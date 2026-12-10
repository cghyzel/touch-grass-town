import { DEFAULT_SETTINGS, SAVE_VERSION, newGame, type GameState } from "./core/state";

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32) >>> 0;
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Fields carried over from a version 1 save (the old building economy). */
const V1_KEPT = [
  "warmth",
  "streak",
  "grassHashes",
  "log",
  "eventCount",
  "lastTick",
  "rng",
] as const;

/** Load a save, migrating old versions (SAV-2) and surviving corruption (SAV-3). */
export function deserialize(json: string | null, now: number): GameState {
  let raw: unknown;
  try {
    raw = json === null ? null : JSON.parse(json);
  } catch {
    raw = null;
  }
  if (!isObject(raw)) return newGame(now, randomSeed());
  const base = newGame(now, typeof raw.rng === "number" ? raw.rng : randomSeed());

  let src: Record<string, unknown> = raw;
  if (typeof raw.version === "number" && raw.version < 2) {
    src = { timer: raw.timer, settings: raw.settings };
    for (const k of V1_KEPT) if (k in raw) src[k] = raw[k];
  }

  const merged = { ...base } as GameState;
  for (const key of Object.keys(base) as (keyof GameState)[]) {
    const v = src[key];
    if (v === undefined) continue;
    if (Array.isArray(base[key])) {
      if (Array.isArray(v)) (merged as unknown as Record<string, unknown>)[key] = v;
    } else if (isObject(base[key])) {
      if (isObject(v))
        (merged as unknown as Record<string, unknown>)[key] = { ...(base[key] as object), ...v };
    } else if (typeof v === typeof base[key]) {
      (merged as unknown as Record<string, unknown>)[key] = v;
    }
  }
  merged.settings = { ...DEFAULT_SETTINGS, ...merged.settings };
  merged.version = SAVE_VERSION;
  return merged;
}
