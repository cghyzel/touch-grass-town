import { describe, expect, it } from "vitest";
import { applyDecay, changeWarmth, seasonMultiplier, seasonOf } from "../../src/core/seasons";
import { submitGrassPhoto } from "../../src/core/grass-rules";
import { endBreakEarly, startFocus } from "../../src/core/timer";
import { advance } from "../../src/core/tick";
import { MIN, T0, clock, game, give } from "./helpers";

function inBreak() {
  const s = game();
  startFocus(s, T0, clock);
  advance(s, T0 + 25 * MIN, clock);
  return s;
}
const photo = (hash = "0000000000000000") => ({ ratio: 0.8, hash, takenAt: T0 + 26 * MIN });

describe("Seasons and Warmth", () => {
  it("SEA-1: warmth is clamped to 0–100", () => {
    const s = game();
    changeWarmth(s, 50, T0);
    expect(s.warmth).toBe(100);
    changeWarmth(s, -500, T0);
    expect(s.warmth).toBe(0);
  });

  it("SEA-2: warmth decays 1 per 12 game minutes in every phase", () => {
    const s = game();
    applyDecay(s, 12, T0);
    expect(s.warmth).toBeCloseTo(59);
    const f = game();
    startFocus(f, T0, clock);
    advance(f, T0 + 24 * MIN, clock);
    expect(f.warmth).toBeCloseTo(58);
  });

  it("SEA-3: an accepted grass photo gives warmth, streak and grass count", () => {
    const s = inBreak();
    s.warmth = 60;
    expect(submitGrassPhoto(s, photo(), T0 + 26 * MIN)).toEqual({ ok: true, warmth: 25 });
    expect(s.warmth).toBe(85);
    expect(s.streak).toBe(1);
    expect(s.grassTouched).toBe(1);
  });

  it("SEA-4: a break that ends without grass costs warmth and the streak", () => {
    const s = inBreak();
    s.streak = 4;
    advance(s, T0 + 30 * MIN, clock);
    expect(s.streak).toBe(0);
    expect(s.warmth).toBeCloseTo(60 - 5 - 30 / 12, 5);

    const t = inBreak();
    t.streak = 2;
    endBreakEarly(t, T0 + 25 * MIN);
    expect(t.warmth).toBeCloseTo(60 - 5 - 25 / 12, 5);
    expect(t.streak).toBe(0);

    const u = inBreak();
    submitGrassPhoto(u, photo(), T0 + 26 * MIN);
    endBreakEarly(u, T0 + 26 * MIN);
    expect(u.streak).toBe(1);
  });

  it("SEA-5: seasons follow warmth thresholds with growth multipliers", () => {
    expect(seasonOf(76)).toBe("summer");
    expect(seasonOf(75)).toBe("spring");
    expect(seasonOf(55)).toBe("spring");
    expect(seasonOf(54.9)).toBe("autumn");
    expect(seasonOf(35)).toBe("autumn");
    expect(seasonOf(34.9)).toBe("winter");
    expect(seasonOf(9.9)).toBe("deep");
    expect(seasonMultiplier("summer")).toBe(1.25);
    expect(seasonMultiplier("spring")).toBe(1);
    expect(seasonMultiplier("autumn")).toBe(1);
    expect(seasonMultiplier("winter")).toBe(0.5);
    expect(seasonMultiplier("deep")).toBe(0);
  });

  it("SEA-6: deep winter freezes the newest building, then one every 30 minutes", () => {
    const s = game();
    give(s, "well");
    give(s, "smithy");
    s.warmth = 12;
    changeWarmth(s, -3, T0);
    expect(s.frozen).toEqual([3]);
    for (let i = 0; i < 30; i++) applyDecay(s, 1, T0);
    expect(s.frozen).toEqual([3, 2]);
  });

  it("SEA-6: the first cottage never freezes", () => {
    const s = game();
    s.warmth = 5;
    s.frozen = [1];
    for (let i = 0; i < 120; i++) applyDecay(s, 1, T0);
    expect(s.frozen).toEqual([1]);
  });

  it("SEA-7: reaching 35 warmth thaws everything and ends hardship", () => {
    const s = game();
    give(s, "cottage");
    s.warmth = 20;
    s.frozen = [1];
    s.damaged = [2];
    s.fever = true;
    changeWarmth(s, 15, T0);
    expect(s.frozen).toEqual([]);
    expect(s.damaged).toEqual([]);
    expect(s.fever).toBe(false);
    expect(s.log.at(-1)?.text).toMatch(/thaw/i);
  });

  it("SEA-8: hardship never removes buildings", () => {
    const s = game();
    give(s, "cottage", 3);
    const town = [...s.town];
    s.warmth = 9;
    for (let i = 0; i < 200; i++) applyDecay(s, 1, T0);
    expect(s.frozen.length).toBeGreaterThan(1);
    expect(s.town).toEqual(town);
  });
});
