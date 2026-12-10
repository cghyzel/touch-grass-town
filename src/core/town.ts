import { seasonMultiplier, seasonOf } from "./seasons";
import { addLog, isDisabled, type BuildingId, type GameState } from "./state";

export const BUILDINGS: Record<BuildingId, { name: string; emoji: string }> = {
  cottage: { name: "Cottage", emoji: "🏠" },
  field: { name: "Field", emoji: "🌾" },
  well: { name: "Well", emoji: "🪣" },
  windmill: { name: "Windmill", emoji: "🌬️" },
  smithy: { name: "Smithy", emoji: "⚒️" },
  tavern: { name: "Tavern", emoji: "🍺" },
  market: { name: "Market", emoji: "🧺" },
  chapel: { name: "Chapel", emoji: "🔔" },
  watchtower: { name: "Watchtower", emoji: "🏰" },
};

/** GRW-5: raised in this order after the starting Cottage and Field, then CYCLE repeats. */
export const PROGRESSION: BuildingId[] = [
  "cottage",
  "well",
  "field",
  "cottage",
  "windmill",
  "cottage",
  "smithy",
  "field",
  "tavern",
  "cottage",
  "market",
  "cottage",
  "chapel",
  "field",
  "cottage",
  "watchtower",
];
export const CYCLE: BuildingId[] = [
  "cottage",
  "field",
  "cottage",
  "smithy",
  "cottage",
  "watchtower",
];
const START = 2;

export function nextBuilding(s: GameState): BuildingId {
  const k = Math.max(0, s.town.length - START);
  return k < PROGRESSION.length ? PROGRESSION[k] : CYCLE[(k - PROGRESSION.length) % CYCLE.length];
}

export function nextCost(s: GameState): number {
  return 10 + 3 * Math.max(0, s.town.length - START);
}

export function growthMultiplier(s: GameState): number {
  return (
    seasonMultiplier(seasonOf(s.warmth)) * (1 + 0.1 * Math.min(s.streak, 5)) * (s.fever ? 0.5 : 1)
  );
}

/** GRW-2: growth per game minute of focus. */
export function growthPerFocusMinute(s: GameState): number {
  return growthMultiplier(s);
}

export type Rank = "Hamlet" | "Village" | "Town" | "City";
export function rankOf(buildings: number): Rank {
  if (buildings >= 30) return "City";
  if (buildings >= 15) return "Town";
  if (buildings >= 6) return "Village";
  return "Hamlet";
}

/** GRW-4: add growth points and raise every building they pay for. */
export function addGrowth(s: GameState, points: number, now: number): void {
  s.growth += points;
  while (s.growth >= nextCost(s) - 1e-9) {
    const cost = nextCost(s);
    const id = nextBuilding(s);
    const before = rankOf(s.town.length);
    s.growth = Math.max(0, s.growth - cost);
    s.town.push(id);
    addLog(s, now, `A new ${BUILDINGS[id].name.toLowerCase()} was raised.`, "good");
    const after = rankOf(s.town.length);
    if (after !== before) addLog(s, now, `The settlement is now a ${after}!`, "good");
  }
}

export function villagers(s: GameState): number {
  let n = 0;
  s.town.forEach((b, i) => {
    if (!isDisabled(s, i)) n += b === "cottage" ? 3 : 1;
  });
  return n;
}
