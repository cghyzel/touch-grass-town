import { describe, expect, it } from "vitest";
import {
  applyFoodAndPopulation,
  focusBonus,
  housing,
  productionPerMinute,
} from "../../src/core/economy";
import { startFocus } from "../../src/core/timer";
import { advance } from "../../src/core/tick";
import { MIN, T0, clock, game, give, strip } from "./helpers";

describe("Economy", () => {
  it("ECO-1: a new game starts with the documented resources and town", () => {
    const s = game();
    expect(s.res).toEqual({ gold: 30, wood: 20, food: 20, population: 2, sunlight: 0, focus: 0 });
    expect(s.buildings.hut).toBe(1);
    expect(s.buildings.farm).toBe(1);
    expect(s.buildOrder).toEqual(["hut", "farm"]);
    expect(s.warmth).toBe(60);
    expect(s.townHall).toBe(0);
  });

  it("ECO-2: buildings and villagers produce at their base rates", () => {
    const s = game();
    give(s, "lumber");
    give(s, "market");
    give(s, "bakery");
    const p = productionPerMinute(s);
    expect(p.gold).toBeCloseTo(3 + 1 + 2 * 0.2);
    expect(p.wood).toBeCloseTo(2);
    expect(p.food).toBeCloseTo(3 + 4);
  });

  it("ECO-3: wells, town hall, focus and season multiply production", () => {
    const s = game();
    give(s, "well", 2);
    give(s, "market");
    s.townHall = 2;
    s.warmth = 80;
    startFocus(s, T0, clock);
    const p = productionPerMinute(s);
    const common = 1.2 * 2 * 1.25;
    expect(p.food).toBeCloseTo(3 * common);
    expect(p.gold).toBeCloseTo((3 + 2 * 0.2) * common * 1.5);
  });

  it("ECO-4: villagers eat, and starving towns shrink", () => {
    const s = game();
    strip(s, "farm");
    s.res.food = 0;
    s.res.population = 4;
    applyFoodAndPopulation(s, 1);
    expect(s.res.food).toBe(0);
    expect(s.res.population).toBeCloseTo(3.5);
  });

  it("ECO-4: fed towns grow up to housing, faster in summer, not in winter", () => {
    const s = game();
    expect(housing(s)).toBe(4);
    applyFoodAndPopulation(s, 1);
    expect(s.res.population).toBeCloseTo(2.5);
    expect(s.res.food).toBeCloseTo(20 - 1);

    const summer = game();
    summer.warmth = 90;
    applyFoodAndPopulation(summer, 1);
    expect(summer.res.population).toBeCloseTo(3);

    const winter = game();
    winter.warmth = 20;
    applyFoodAndPopulation(winter, 1);
    expect(winter.res.population).toBeCloseTo(2);

    const full = game();
    full.res.population = 4;
    applyFoodAndPopulation(full, 5);
    expect(full.res.population).toBe(4);
  });

  it("ECO-5: resources never go negative and population never below 1", () => {
    const s = game();
    strip(s, "farm");
    s.res.food = 0;
    s.res.population = 1.2;
    applyFoodAndPopulation(s, 10);
    expect(s.res.population).toBe(1);
    expect(s.res.food).toBe(0);
  });

  it("ECO-6: a completed focus gives a Focus token and a Gold bonus", () => {
    const s = game();
    expect(focusBonus(s)).toBe(25);
    s.townHall = 1;
    expect(focusBonus(s)).toBe(38);
    s.settings.focusMinutes = 50;
    expect(focusBonus(s)).toBe(75);

    const t = game();
    startFocus(t, T0, clock);
    advance(t, T0 + 25 * MIN, clock);
    expect(t.res.focus).toBe(1);
  });

  it("ECO-7: offline simulation is capped at 8 hours but timers still resolve", () => {
    const s = game();
    s.warmth = 60;
    startFocus(s, T0, clock);
    advance(s, T0 + 24 * 60 * MIN, clock);
    // 480 game minutes of decay = 40, plus 5 for the missed grass break.
    expect(s.warmth).toBeCloseTo(60 - 40 - 5, 5);
    expect(s.timer.phase).toBe("idle");
    expect(s.timer.completedFocus).toBe(1);
    expect(s.lastTick).toBe(T0 + 24 * 60 * MIN);
  });
});
