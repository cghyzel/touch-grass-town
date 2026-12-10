import { isWinter, seasonOf } from "./seasons";
import { addLog, isDisabled, type GameState } from "./state";

export type HardshipEvent = "collapse" | "fever" | "blizzard";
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
  applyEvent(s, pick < 1 / 3 ? "collapse" : pick < 2 / 3 ? "fever" : "blizzard", now);
}

export function applyEvent(s: GameState, kind: HardshipEvent, now: number): void {
  s.eventCount++;
  if (kind === "collapse") {
    for (let i = s.town.length - 1; i >= 1; i--) {
      if (!isDisabled(s, i)) {
        s.damaged.push(i);
        addLog(s, now, `Heavy snow caved in the ${s.town[i]} roof.`, "bad");
        return;
      }
    }
  }
  if (kind === "fever" && !s.fever) {
    s.fever = true;
    addLog(s, now, "A fever spreads. The town grows at half speed until the thaw.", "bad");
    return;
  }
  s.growth /= 2;
  addLog(s, now, "A blizzard! Half the work toward the next building was lost.", "bad");
}
