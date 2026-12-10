export const SAVE_VERSION = 2;

export type Phase = "idle" | "focus" | "break";
export type BuildingId =
  | "cottage"
  | "field"
  | "well"
  | "windmill"
  | "smithy"
  | "tavern"
  | "market"
  | "chapel"
  | "watchtower";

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
  /** Every building in the order it was raised; frozen/damaged refer to indexes here. */
  town: BuildingId[];
  /** Growth points saved toward the next building. */
  growth: number;
  frozen: number[];
  damaged: number[];
  fever: boolean;
  warmth: number;
  streak: number;
  grassTouched: number;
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
    town: ["cottage", "field"],
    growth: 0,
    frozen: [],
    damaged: [],
    fever: false,
    warmth: 60,
    streak: 0,
    grassTouched: 0,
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

/** Is the building at this town index frozen or damaged? */
export function isDisabled(s: GameState, index: number): boolean {
  return s.frozen.includes(index) || s.damaged.includes(index);
}
