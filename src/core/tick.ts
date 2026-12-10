import { applyFloors, applyFoodAndPopulation, applyProduction } from "./economy";
import { rollEvents } from "./events";
import { applyDecay, applyWinterUpkeep } from "./seasons";
import { completePhase, type GameEvent } from "./timer";
import { addLog, type Clock, type GameState } from "./state";

export const OFFLINE_CAP_MINUTES = 480;

/** Simulate `minutes` game minutes with the current phase. */
export function step(s: GameState, minutes: number, now: number): void {
  applyProduction(s, minutes);
  applyFoodAndPopulation(s, minutes);
  applyWinterUpkeep(s, minutes);
  applyDecay(s, minutes, now);
  rollEvents(s, minutes, now);
  applyFloors(s);
}

/**
 * Bring the game up to `now` (TMR-5, ECO-7). Simulation runs in steps of at most one
 * game minute, split exactly at timer boundaries so focus bonuses apply only to focus time.
 */
export function advance(s: GameState, now: number, clock: Clock): GameEvent[] {
  const events: GameEvent[] = [];
  if (now <= s.lastTick) return events;
  let t = s.lastTick;
  const capStart = now - OFFLINE_CAP_MINUTES * clock.minuteMs;
  if (t < capStart) {
    // Resolve timer transitions inside the skipped stretch, then jump.
    while (s.timer.phase !== "idle" && s.timer.endsAt <= capStart)
      events.push(completePhase(s, clock));
    addLog(s, now, "You were away a long time. Only the last 8 hours were counted.", "info");
    t = capStart;
  }
  while (t < now) {
    const boundary = s.timer.phase === "idle" ? Infinity : s.timer.endsAt;
    if (boundary <= t) {
      events.push(completePhase(s, clock));
      continue;
    }
    const segEnd = Math.min(now, boundary, t + clock.minuteMs);
    step(s, (segEnd - t) / clock.minuteMs, segEnd);
    t = segEnd;
  }
  while (s.timer.phase !== "idle" && s.timer.endsAt <= now) events.push(completePhase(s, clock));
  s.lastTick = now;
  return events;
}
