import { describe, expect, it } from "vitest";
import { applyEvent, rollEvents } from "../../src/core/events";
import { addLog } from "../../src/core/state";
import { activeCount } from "../../src/core/buildings";
import { T0, game, give } from "./helpers";

describe("Hardship events", () => {
  it("EVT-1: events never happen outside winter", () => {
    const s = game();
    s.warmth = 50;
    const before = structuredClone(s);
    for (let i = 0; i < 1000; i++) rollEvents(s, 1, T0);
    expect(s.log).toEqual(before.log);
    expect(s.res).toEqual(before.res);
  });

  it("EVT-1: winter has about a 5% chance per game minute", () => {
    const s = game(42);
    s.warmth = 20;
    s.res.population = 1e6;
    for (let i = 0; i < 2000; i++) rollEvents(s, 1, T0);
    // Expected about 100 events in 2000 winter minutes.
    expect(s.eventCount).toBeGreaterThan(60);
    expect(s.eventCount).toBeLessThan(150);
  });

  it("EVT-2: the same seed gives the same events", () => {
    const a = game(7);
    const b = game(7);
    for (const s of [a, b]) {
      give(s, "hut", 3);
      give(s, "well");
      s.warmth = 20;
      s.res.population = 50;
      for (let i = 0; i < 300; i++) rollEvents(s, 1, T0 + i);
    }
    expect(a).toEqual(b);
    expect(a.eventCount).toBeGreaterThan(0);
  });

  it("EVT-3: a frozen well disables every well", () => {
    const s = game();
    give(s, "well", 2);
    applyEvent(s, "frozenWell", T0);
    expect(s.wellsFrozen).toBe(true);
    expect(activeCount(s, "well")).toBe(0);
  });

  it("EVT-4: sickness takes 20% of the population, never below 1", () => {
    const s = game();
    s.res.population = 10;
    applyEvent(s, "sickness", T0);
    expect(s.res.population).toBeCloseTo(8);
    s.res.population = 1.1;
    applyEvent(s, "sickness", T0);
    expect(s.res.population).toBe(1);
  });

  it("EVT-5: a collapsed roof damages a hut other than the first", () => {
    const s = game();
    give(s, "hut");
    applyEvent(s, "collapse", T0);
    expect(s.damaged).toEqual([2]);
    expect(activeCount(s, "hut")).toBe(1);

    const lone = game();
    lone.res.population = 10;
    applyEvent(lone, "collapse", T0);
    expect(lone.damaged).toEqual([]);
    expect(lone.res.population).toBeCloseTo(8);
  });

  it("EVT-6: every event is logged and the log keeps the newest 100", () => {
    const s = game();
    applyEvent(s, "sickness", T0);
    expect(s.log.at(-1)).toMatchObject({ t: T0, kind: "bad" });
    for (let i = 0; i < 150; i++) addLog(s, T0 + i, `entry ${i}`, "info");
    expect(s.log).toHaveLength(100);
    expect(s.log.at(-1)?.text).toBe("entry 149");
  });
});
