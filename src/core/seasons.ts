import { addLog, isDisabled, type GameState } from "./state";

export type Season = "summer" | "spring" | "autumn" | "winter" | "deep";

export const THAW_AT = 35;
export const DEEP_AT = 10;
export const MINUTES_PER_WARMTH = 12;
export const FREEZE_EVERY = 30;

export function seasonOf(warmth: number): Season {
  if (warmth > 75) return "summer";
  if (warmth >= 55) return "spring";
  if (warmth >= THAW_AT) return "autumn";
  if (warmth >= DEEP_AT) return "winter";
  return "deep";
}

export function isWinter(season: Season): boolean {
  return season === "winter" || season === "deep";
}

/** SEA-5 growth multiplier. */
export function seasonMultiplier(season: Season): number {
  if (season === "summer") return 1.25;
  if (season === "winter") return 0.5;
  if (season === "deep") return 0;
  return 1;
}

/** Change warmth, clamp it, and apply deep-freeze / thaw crossings (SEA-1, SEA-6, SEA-7). */
export function changeWarmth(s: GameState, delta: number, now: number): void {
  const before = s.warmth;
  s.warmth = Math.min(100, Math.max(0, before + delta));
  if (before >= DEEP_AT && s.warmth < DEEP_AT) {
    s.deepMinutes = 0;
    addLog(s, now, "Deep winter! The cold creeps into every house.", "bad");
    freezeNewest(s, now);
  }
  if (before < THAW_AT && s.warmth >= THAW_AT) thaw(s, now);
}

export function freezeNewest(s: GameState, now: number): boolean {
  for (let i = s.town.length - 1; i >= 1; i--) {
    if (!isDisabled(s, i)) {
      s.frozen.push(i);
      addLog(s, now, `The ${s.town[i]} froze solid.`, "bad");
      return true;
    }
  }
  return false;
}

export function thaw(s: GameState, now: number): void {
  const hadHardship = s.frozen.length > 0 || s.damaged.length > 0 || s.fever;
  s.frozen = [];
  s.damaged = [];
  s.fever = false;
  s.deepMinutes = 0;
  addLog(
    s,
    now,
    hadHardship ? "The thaw! The town is mended and well again." : "The thaw! Winter is over.",
    "good",
  );
}

export function applyDecay(s: GameState, minutes: number, now: number): void {
  changeWarmth(s, -minutes / MINUTES_PER_WARMTH, now);
  if (seasonOf(s.warmth) === "deep") {
    s.deepMinutes += minutes;
    while (s.deepMinutes >= FREEZE_EVERY) {
      s.deepMinutes -= FREEZE_EVERY;
      freezeNewest(s, now);
    }
  }
}
