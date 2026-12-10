import { isDisabled } from "./buildings";
import { isWinter, seasonOf } from "./seasons";
import { addLog, type GameState } from "./state";

export type HardshipEvent = "frozenWell" | "sickness" | "collapse";
export const EVENT_CHANCE_PER_MINUTE = 0.05;

/** mulberry32 step; advances the seed stored in the save (EVT-2). */
export function nextRandom(s: GameState): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rollEvents(s: GameState, minutes: number, now: number): void {
  if (!isWinter(seasonOf(s.warmth))) return;
  const p = 1 - (1 - EVENT_CHANCE_PER_MINUTE) ** minutes;
  if (nextRandom(s) >= p) return;
  const pick = nextRandom(s);
  const kind: HardshipEvent = pick < 1 / 3 ? "frozenWell" : pick < 2 / 3 ? "sickness" : "collapse";
  applyEvent(s, kind, now);
}

export function applyEvent(s: GameState, kind: HardshipEvent, now: number): void {
  if (kind === "frozenWell" && s.buildings.well > 0 && !s.wellsFrozen) {
    s.wellsFrozen = true;
    s.eventCount++;
    addLog(s, now, "The wells froze over. No more production bonus until the thaw.", "bad");
    return;
  }
  if (kind === "collapse") {
    for (let i = s.buildOrder.length - 1; i >= 1; i--) {
      if (s.buildOrder[i] === "hut" && !isDisabled(s, i)) {
        s.damaged.push(i);
        s.eventCount++;
        addLog(s, now, "Snow collapsed a hut roof. Its family is out in the cold.", "bad");
        return;
      }
    }
  }
  const lost = s.res.population - Math.max(1, s.res.population * 0.8);
  s.res.population = Math.max(1, s.res.population * 0.8);
  s.eventCount++;
  addLog(s, now, `A winter sickness spread. ${Math.round(lost)} villager(s) left.`, "bad");
}
