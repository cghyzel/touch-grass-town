import { newGame, type BuildingId, type GameState } from "../../src/core/state";

export const MIN = 60_000;
export const clock = { minuteMs: MIN };
export const T0 = 1_767_225_600_000; // 2026-01-01T00:00:00Z

export function game(seed = 1): GameState {
  return newGame(T0, seed);
}

/** Add buildings to the town directly (test setup only). */
export function give(s: GameState, id: BuildingId, n = 1): void {
  for (let i = 0; i < n; i++) s.town.push(id);
}
