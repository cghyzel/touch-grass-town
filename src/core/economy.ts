import { activeCount } from "./buildings";
import { isWinter, seasonMultiplier, seasonOf } from "./seasons";
import type { GameState } from "./state";

export interface Production {
  gold: number;
  wood: number;
  food: number;
}

export function housing(s: GameState): number {
  return 4 * activeCount(s, "hut");
}

export function productionPerMinute(s: GameState): Production {
  const n = (id: Parameters<typeof activeCount>[1]) => activeCount(s, id);
  const mult =
    (1 + 0.1 * n("well")) *
    (s.timer.phase === "focus" ? 2 : 1) *
    seasonMultiplier(seasonOf(s.warmth));
  const goldMult = 1 + 0.25 * s.townHall;
  return {
    gold: (3 * n("market") + n("bakery") + 0.2 * s.res.population) * mult * goldMult,
    wood: 2 * n("lumber") * mult,
    food: (3 * n("farm") + 4 * n("bakery")) * mult,
  };
}

export function applyProduction(s: GameState, minutes: number): void {
  const p = productionPerMinute(s);
  s.res.gold += p.gold * minutes;
  s.res.wood += p.wood * minutes;
  s.res.food += p.food * minutes;
}

export function applyFoodAndPopulation(s: GameState, minutes: number): void {
  const need = 0.5 * s.res.population * minutes;
  if (s.res.food >= need && s.res.food > 0) {
    s.res.food -= need;
    const cap = housing(s);
    const season = seasonOf(s.warmth);
    if (s.res.population < cap && !isWinter(season)) {
      const rate = season === "summer" ? 1 : 0.5;
      s.res.population = Math.min(cap, s.res.population + rate * minutes);
    }
  } else {
    s.res.food = 0;
    s.res.population = Math.max(1, s.res.population - 0.5 * minutes);
  }
}

export function focusBonus(s: GameState): number {
  return Math.round(s.settings.focusMinutes * (1 + 0.5 * s.townHall));
}

/** ECO-5: clamp everything to its floor. */
export function applyFloors(s: GameState): void {
  for (const k of Object.keys(s.res) as (keyof typeof s.res)[]) s.res[k] = Math.max(0, s.res[k]);
  s.res.population = Math.max(1, s.res.population);
}
