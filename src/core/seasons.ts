import { activeCount, isDisabled, parkDecayFactor } from "./buildings";
import { addLog, type GameState } from "./state";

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

export function seasonMultiplier(season: Season): number {
  if (season === "summer") return 1.25;
  return isWinter(season) ? 0.5 : 1;
}

/** Change warmth, clamp it, and apply deep-freeze / thaw crossings (SEA-1, SEA-7, SEA-8). */
export function changeWarmth(s: GameState, delta: number, now: number): void {
  const before = s.warmth;
  s.warmth = Math.min(100, Math.max(0, before + delta));
  if (before >= DEEP_AT && s.warmth < DEEP_AT) {
    s.deepMinutes = 0;
    addLog(s, now, "Deep winter! The cold creeps into the town.", "bad");
    freezeNewest(s, now);
  }
  if (before < THAW_AT && s.warmth >= THAW_AT) thaw(s, now);
}

export function freezeNewest(s: GameState, now: number): boolean {
  for (let i = s.buildOrder.length - 1; i >= 1; i--) {
    if (!isDisabled(s, i)) {
      s.frozen.push(i);
      addLog(s, now, `A ${s.buildOrder[i]} froze solid.`, "bad");
      return true;
    }
  }
  return false;
}

export function thaw(s: GameState, now: number): void {
  const hadHardship = s.frozen.length > 0 || s.damaged.length > 0 || s.wellsFrozen;
  s.frozen = [];
  s.damaged = [];
  s.wellsFrozen = false;
  s.deepMinutes = 0;
  addLog(
    s,
    now,
    hadHardship
      ? "The thaw! Everything is repaired and working again."
      : "The thaw! Winter is over.",
    "good",
  );
}

export function applyDecay(s: GameState, minutes: number, now: number): void {
  changeWarmth(s, -(minutes / MINUTES_PER_WARMTH) * parkDecayFactor(s), now);
  if (seasonOf(s.warmth) === "deep") {
    s.deepMinutes += minutes;
    while (s.deepMinutes >= FREEZE_EVERY) {
      s.deepMinutes -= FREEZE_EVERY;
      freezeNewest(s, now);
    }
  }
}

export function applyWinterUpkeep(s: GameState, minutes: number): void {
  if (!isWinter(seasonOf(s.warmth))) return;
  const need = 0.5 * activeCount(s, "hut") * minutes;
  if (s.res.wood >= need) {
    s.res.wood -= need;
  } else {
    s.res.wood = 0;
    s.res.population = Math.max(1, s.res.population - 0.5 * minutes);
  }
}
