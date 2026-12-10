import { describe, expect, it } from "vitest";
import { abandonFocus, endBreakEarly, startFocus, updateSettings } from "../../src/core/timer";
import { advance } from "../../src/core/tick";
import { MIN, T0, clock, game } from "./helpers";

describe("Timer", () => {
  it("TMR-1: starting focus from idle sets phase, startedAt and endsAt", () => {
    const s = game();
    startFocus(s, T0, clock);
    expect(s.timer).toMatchObject({ phase: "focus", startedAt: T0, endsAt: T0 + 25 * MIN });
  });

  it("TMR-1: starting focus is ignored when not idle", () => {
    const s = game();
    startFocus(s, T0, clock);
    startFocus(s, T0 + MIN, clock);
    expect(s.timer.startedAt).toBe(T0);
  });

  it("TMR-2: a completed focus starts a break at the focus end time", () => {
    const s = game();
    startFocus(s, T0, clock);
    advance(s, T0 + 25 * MIN + 7_000, clock);
    expect(s.timer).toMatchObject({
      phase: "break",
      startedAt: T0 + 25 * MIN,
      endsAt: T0 + 30 * MIN,
      completedFocus: 1,
    });
  });

  it("TMR-3: every 4th completed focus is followed by a long break", () => {
    const s = game();
    let t = T0;
    for (let i = 1; i <= 4; i++) {
      startFocus(s, t, clock);
      t += 25 * MIN;
      advance(s, t, clock);
      expect(s.timer.phase).toBe("break");
      if (i < 4) {
        expect(s.timer.endsAt - s.timer.startedAt).toBe(5 * MIN);
        endBreakEarly(s, t);
      }
    }
    expect(s.timer.endsAt - s.timer.startedAt).toBe(15 * MIN);
    expect(s.timer.isLong).toBe(true);
  });

  it("TMR-4: a break ends to idle when its time is up", () => {
    const s = game();
    startFocus(s, T0, clock);
    advance(s, T0 + 30 * MIN, clock);
    expect(s.timer.phase).toBe("idle");
  });

  it("TMR-4: ending a break early returns to idle", () => {
    const s = game();
    startFocus(s, T0, clock);
    advance(s, T0 + 26 * MIN, clock);
    endBreakEarly(s, T0 + 26 * MIN);
    expect(s.timer.phase).toBe("idle");
  });

  it("TMR-5: missed transitions are applied in order at their true times", () => {
    const s = game();
    startFocus(s, T0, clock);
    const events = advance(s, T0 + 60 * MIN, clock);
    expect(events).toEqual([
      { type: "phaseEnded", phase: "focus", at: T0 + 25 * MIN },
      { type: "phaseEnded", phase: "break", at: T0 + 30 * MIN },
    ]);
    expect(s.timer.phase).toBe("idle");
    expect(s.lastTick).toBe(T0 + 60 * MIN);
  });

  it("TMR-6: abandoning focus gives no bonus or completed count but keeps growth", () => {
    const s = game();
    startFocus(s, T0, clock);
    advance(s, T0 + 4 * MIN, clock);
    abandonFocus(s);
    expect(s.timer.phase).toBe("idle");
    expect(s.growth).toBeCloseTo(4);
    expect(s.timer.completedFocus).toBe(0);
    expect(advance(s, T0 + 40 * MIN, clock)).toEqual([]);
    expect(s.growth).toBeCloseTo(4);
  });

  it("TMR-7: durations are configurable, rounded and clamped", () => {
    const s = game();
    updateSettings(s, {
      focusMinutes: 50,
      breakMinutes: 0,
      longBreakMinutes: 500,
      longBreakEvery: 99,
    });
    expect(s.settings).toMatchObject({
      focusMinutes: 50,
      breakMinutes: 1,
      longBreakMinutes: 120,
      longBreakEvery: 12,
    });
    updateSettings(s, { focusMinutes: 12.7 });
    expect(s.settings.focusMinutes).toBe(13);
    startFocus(s, T0, clock);
    expect(s.timer.endsAt).toBe(T0 + 13 * MIN);
  });

  it("TMR-8: phases that run out of time produce phaseEnded events; player ends do not", () => {
    const s = game();
    startFocus(s, T0, clock);
    expect(advance(s, T0 + 25 * MIN, clock)).toEqual([
      { type: "phaseEnded", phase: "focus", at: T0 + 25 * MIN },
    ]);
    endBreakEarly(s, T0 + 25 * MIN);
    expect(advance(s, T0 + 40 * MIN, clock)).toEqual([]);
  });

  it("TMR-9: offline simulation is capped at 8 hours but timers still resolve", () => {
    const s = game();
    startFocus(s, T0, clock);
    advance(s, T0 + 24 * 60 * MIN, clock);
    // 480 game minutes of decay = 40, plus 5 for the missed grass break.
    expect(s.warmth).toBeCloseTo(60 - 40 - 5, 5);
    expect(s.timer.phase).toBe("idle");
    expect(s.timer.completedFocus).toBe(1);
    expect(s.lastTick).toBe(T0 + 24 * 60 * MIN);
  });
});
