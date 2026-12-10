import { describe, expect, it } from "vitest";
import { applyEvent, rollEvents } from "../../src/core/events";
import { addLog } from "../../src/core/state";
import { T0, game, give } from "./helpers";

describe("Hardship events", () => {
  it("EVT-1: events never happen outside winter", () => {
    const s = game();
    s.warmth = 50;
    s.growth = 8;
    const before = structuredClone(s);
    for (let i = 0; i < 1000; i++) rollEvents(s, 1, T0);
    expect(s).toEqual(before);
  });

  it("EVT-1: winter has about a 5% chance per game minute", () => {
    const s = game(42);
    s.warmth = 20;
    for (let i = 0; i < 2000; i++) rollEvents(s, 1, T0);
    // Expected about 100 events in 2000 winter minutes.
    expect(s.eventCount).toBeGreaterThan(60);
    expect(s.eventCount).toBeLessThan(150);
  });

  it("EVT-2: the same seed gives the same events", () => {
    const a = game(7);
    const b = game(7);
    for (const s of [a, b]) {
      give(s, "cottage", 3);
      s.warmth = 20;
      s.growth = 9;
      for (let i = 0; i < 300; i++) rollEvents(s, 1, T0 + i);
    }
    expect(a).toEqual(b);
    expect(a.eventCount).toBeGreaterThan(0);
  });

  it("EVT-3: a collapsed roof damages the newest building but not the first cottage", () => {
    const s = game();
    give(s, "smithy");
    applyEvent(s, "collapse", T0);
    expect(s.damaged).toEqual([2]);
    applyEvent(s, "collapse", T0);
    expect(s.damaged).toEqual([2, 1]);

    const lone = game();
    lone.town = ["cottage"];
    lone.growth = 8;
    applyEvent(lone, "collapse", T0);
    expect(lone.damaged).toEqual([]);
    expect(lone.growth).toBe(4);
  });

  it("EVT-4: a fever halves growth until the thaw; a second one is a blizzard", () => {
    const s = game();
    s.growth = 6;
    applyEvent(s, "fever", T0);
    expect(s.fever).toBe(true);
    expect(s.growth).toBe(6);
    applyEvent(s, "fever", T0);
    expect(s.growth).toBe(3);
  });

  it("EVT-5: a blizzard loses half the saved growth", () => {
    const s = game();
    s.growth = 9;
    applyEvent(s, "blizzard", T0);
    expect(s.growth).toBe(4.5);
  });

  it("EVT-6: every event is logged and the log keeps the newest 100", () => {
    const s = game();
    applyEvent(s, "blizzard", T0);
    expect(s.log.at(-1)).toMatchObject({ t: T0, kind: "bad" });
    expect(s.eventCount).toBe(1);
    for (let i = 0; i < 150; i++) addLog(s, T0 + i, `entry ${i}`, "info");
    expect(s.log).toHaveLength(100);
    expect(s.log.at(-1)?.text).toBe("entry 149");
  });
});
