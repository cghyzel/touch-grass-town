import { describe, expect, it } from "vitest";
import {
  BUILDINGS,
  addGrowth,
  growthPerFocusMinute,
  nextBuilding,
  nextCost,
  rankOf,
  villagers,
} from "../../src/core/town";
import { startFocus } from "../../src/core/timer";
import { advance } from "../../src/core/tick";
import type { BuildingId } from "../../src/core/state";
import { MIN, T0, clock, game, give } from "./helpers";

describe("Town growth", () => {
  it("GRW-1: a new town has a cottage and a field", () => {
    const s = game();
    expect(s.town).toEqual(["cottage", "field"]);
    expect(s.warmth).toBe(60);
    expect(s.growth).toBe(0);
    expect(s.streak).toBe(0);
    expect(s.grassTouched).toBe(0);
  });

  it("GRW-2: growth accrues only while focusing", () => {
    const idle = game();
    advance(idle, T0 + 10 * MIN, clock);
    expect(idle.growth).toBe(0);

    const s = game();
    startFocus(s, T0, clock);
    advance(s, T0 + 6 * MIN, clock);
    expect(s.growth).toBeCloseTo(6);
  });

  it("GRW-2: season, streak and fever multiply growth", () => {
    const s = game();
    expect(growthPerFocusMinute(s)).toBe(1);
    s.warmth = 80;
    expect(growthPerFocusMinute(s)).toBeCloseTo(1.25);
    s.streak = 3;
    expect(growthPerFocusMinute(s)).toBeCloseTo(1.25 * 1.3);
    s.streak = 9;
    expect(growthPerFocusMinute(s)).toBeCloseTo(1.25 * 1.5);
    s.fever = true;
    expect(growthPerFocusMinute(s)).toBeCloseTo(1.25 * 1.5 * 0.5);
    s.warmth = 20;
    s.fever = false;
    s.streak = 0;
    expect(growthPerFocusMinute(s)).toBeCloseTo(0.5);
    s.warmth = 5;
    expect(growthPerFocusMinute(s)).toBe(0);
  });

  it("GRW-3: a completed focus gives a flat 5 growth bonus", () => {
    const s = game();
    s.settings.focusMinutes = 2;
    startFocus(s, T0, clock);
    advance(s, T0 + 2 * MIN, clock);
    expect(s.growth).toBeCloseTo(2 + 5);
  });

  it("GRW-4: buildings rise automatically when growth reaches their cost", () => {
    const s = game();
    expect(nextCost(s)).toBe(10);
    addGrowth(s, 9, T0);
    expect(s.town).toHaveLength(2);
    addGrowth(s, 1, T0);
    expect(s.town).toHaveLength(3);
    expect(s.growth).toBeCloseTo(0);
    expect(nextCost(s)).toBe(13);
    addGrowth(s, 13 + 16 + 2, T0);
    expect(s.town).toHaveLength(5);
    expect(s.growth).toBeCloseTo(2);
    expect(s.log.at(-1)?.text).toMatch(/raised/i);
  });

  it("GRW-5: buildings follow the medieval progression, then cycle", () => {
    const s = game();
    const order: BuildingId[] = [];
    for (let i = 0; i < 22; i++) {
      order.push(nextBuilding(s));
      s.town.push(nextBuilding(s));
    }
    expect(order).toEqual([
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
      "cottage",
      "field",
      "cottage",
      "smithy",
      "cottage",
      "watchtower",
    ]);
    expect(nextBuilding(s)).toBe("cottage");
    for (const id of order) expect(BUILDINGS[id].name).toBeTruthy();
  });

  it("GRW-6: villagers are 3 per active cottage plus 1 per other active building", () => {
    const s = game();
    expect(villagers(s)).toBe(4);
    give(s, "cottage");
    give(s, "smithy");
    expect(villagers(s)).toBe(8);
    s.frozen = [2];
    s.damaged = [3];
    expect(villagers(s)).toBe(4);
  });

  it("GRW-7: rank follows the building count and promotions are logged", () => {
    expect(rankOf(5)).toBe("Hamlet");
    expect(rankOf(6)).toBe("Village");
    expect(rankOf(14)).toBe("Village");
    expect(rankOf(15)).toBe("Town");
    expect(rankOf(29)).toBe("Town");
    expect(rankOf(30)).toBe("City");
    const s = game();
    give(s, "cottage", 3);
    addGrowth(s, nextCost(s), T0);
    expect(s.town).toHaveLength(6);
    expect(s.log.some((e) => /village/i.test(e.text))).toBe(true);
  });
});
