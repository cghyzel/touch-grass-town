import { describe, expect, it } from "vitest";
import {
  BUILDINGS,
  activeCount,
  buy,
  costOf,
  isUnlocked,
  parkDecayFactor,
  townHallCost,
  upgradeTownHall,
} from "../../src/core/buildings";
import { T0, game, give } from "./helpers";

describe("Buildings", () => {
  it("BLD-1: the catalogue has the documented base costs and unlock tiers", () => {
    expect(BUILDINGS.hut).toMatchObject({ cost: { gold: 15, wood: 10 }, tier: 0 });
    expect(BUILDINGS.farm).toMatchObject({ cost: { gold: 20, wood: 5 }, tier: 0 });
    expect(BUILDINGS.lumber).toMatchObject({ cost: { gold: 25 }, tier: 0 });
    expect(BUILDINGS.market).toMatchObject({ cost: { gold: 40, wood: 20 }, tier: 1 });
    expect(BUILDINGS.well).toMatchObject({ cost: { gold: 60, wood: 40 }, tier: 1 });
    expect(BUILDINGS.park).toMatchObject({ cost: { gold: 100, wood: 30, sunlight: 2 }, tier: 1 });
    expect(BUILDINGS.bakery).toMatchObject({ cost: { gold: 80, wood: 40 }, tier: 2 });
    const s = game();
    expect(isUnlocked(s, "farm")).toBe(true);
    expect(isUnlocked(s, "market")).toBe(false);
    s.townHall = 1;
    expect(isUnlocked(s, "market")).toBe(true);
    expect(isUnlocked(s, "bakery")).toBe(false);
  });

  it("BLD-2: costs scale by 1.15 per owned building, including frozen ones", () => {
    const s = game();
    expect(costOf(s, "hut")).toEqual({ gold: 18, wood: 12 });
    give(s, "hut");
    s.frozen.push(2);
    expect(costOf(s, "hut")).toEqual({
      gold: Math.ceil(15 * 1.15 ** 2),
      wood: Math.ceil(10 * 1.15 ** 2),
    });
  });

  it("BLD-3: buying deducts the cost and appends to the build order", () => {
    const s = game();
    expect(buy(s, "lumber", T0)).toBe(true);
    expect(s.res.gold).toBe(5);
    expect(s.buildings.lumber).toBe(1);
    expect(s.buildOrder).toEqual(["hut", "farm", "lumber"]);
  });

  it("BLD-3: unaffordable or locked purchases change nothing", () => {
    const s = game();
    s.res.gold = 10;
    const before = structuredClone(s);
    expect(buy(s, "hut", T0)).toBe(false);
    expect(s).toEqual(before);
    s.res.gold = 1000;
    s.res.wood = 1000;
    const before2 = structuredClone(s);
    expect(buy(s, "market", T0)).toBe(false);
    expect(s).toEqual(before2);
  });

  it("BLD-4: town hall tiers consume Focus tokens and Sunlight", () => {
    expect(townHallCost(1)).toEqual({ gold: 100, wood: 50, focus: 2, sunlight: 1 });
    expect(townHallCost(2)).toEqual({ gold: 400, wood: 200, focus: 6, sunlight: 4 });
    expect(townHallCost(3)).toEqual({ gold: 1500, wood: 800, focus: 12, sunlight: 10 });
    expect(townHallCost(4)).toBeNull();
    const s = game();
    Object.assign(s.res, { gold: 100, wood: 50, focus: 1, sunlight: 1 });
    expect(upgradeTownHall(s, T0)).toBe(false);
    s.res.focus = 2;
    expect(upgradeTownHall(s, T0)).toBe(true);
    expect(s.townHall).toBe(1);
    expect(s.res).toMatchObject({ gold: 0, wood: 0, focus: 0, sunlight: 0 });
    s.townHall = 3;
    Object.assign(s.res, { gold: 1e9, wood: 1e9, focus: 1e9, sunlight: 1e9 });
    expect(upgradeTownHall(s, T0)).toBe(false);
  });

  it("BLD-5: each active park cuts warmth decay by 15%, up to 60%", () => {
    const s = game();
    expect(parkDecayFactor(s)).toBe(1);
    give(s, "park");
    expect(parkDecayFactor(s)).toBeCloseTo(0.85);
    give(s, "park", 5);
    expect(parkDecayFactor(s)).toBeCloseTo(0.4);
    const t = game();
    give(t, "park");
    t.frozen.push(t.buildOrder.length - 1);
    expect(activeCount(t, "park")).toBe(0);
    expect(parkDecayFactor(t)).toBe(1);
  });
});
