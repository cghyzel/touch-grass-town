export const SAVE_VERSION = 1;

export type Phase = "idle" | "focus" | "break";
export type BuildingId = "hut" | "farm" | "lumber" | "market" | "well" | "park" | "bakery";
export const BUILDING_IDS: BuildingId[] = [
  "hut",
  "farm",
  "lumber",
  "market",
  "well",
  "park",
  "bakery",
];

export interface Resources {
  gold: number;
  wood: number;
  food: number;
  population: number;
  sunlight: number;
  focus: number;
}

export interface Settings {
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
  sound: boolean;
  notifications: boolean;
}

export interface TimerState {
  phase: Phase;
  startedAt: number;
  endsAt: number;
  completedFocus: number;
  photoAccepted: boolean;
  isLong: boolean;
}

export type LogKind = "info" | "good" | "bad";
export interface LogEntry {
  t: number;
  text: string;
  kind: LogKind;
}

export interface GameState {
  version: number;
  res: Resources;
  buildings: Record<BuildingId, number>;
  /** Town hall tier, 0–3. */
  townHall: number;
  /** Every building in the order it was acquired; frozen/damaged refer to indexes here. */
  buildOrder: BuildingId[];
  frozen: number[];
  damaged: number[];
  wellsFrozen: boolean;
  warmth: number;
  streak: number;
  /** Game minutes spent in deep winter since the last freeze. */
  deepMinutes: number;
  timer: TimerState;
  settings: Settings;
  grassHashes: string[];
  log: LogEntry[];
  eventCount: number;
  lastTick: number;
  /** Seeded RNG state (EVT-2). */
  rng: number;
}

/** How long a game minute lasts in wall-clock ms (UI-6). */
export interface Clock {
  minuteMs: number;
}
export const REAL_CLOCK: Clock = { minuteMs: 60_000 };

export const DEFAULT_SETTINGS: Settings = {
  focusMinutes: 25,
  breakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  sound: true,
  notifications: false,
};

export function newGame(now: number, seed: number): GameState {
  return {
    version: SAVE_VERSION,
    res: { gold: 30, wood: 20, food: 20, population: 2, sunlight: 0, focus: 0 },
    buildings: { hut: 1, farm: 1, lumber: 0, market: 0, well: 0, park: 0, bakery: 0 },
    townHall: 0,
    buildOrder: ["hut", "farm"],
    frozen: [],
    damaged: [],
    wellsFrozen: false,
    warmth: 60,
    streak: 0,
    deepMinutes: 0,
    timer: {
      phase: "idle",
      startedAt: 0,
      endsAt: 0,
      completedFocus: 0,
      photoAccepted: false,
      isLong: false,
    },
    settings: { ...DEFAULT_SETTINGS },
    grassHashes: [],
    log: [],
    eventCount: 0,
    lastTick: now,
    rng: seed >>> 0,
  };
}

export const LOG_LIMIT = 100;

export function addLog(s: GameState, t: number, text: string, kind: LogKind): void {
  s.log.push({ t, text, kind });
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}
