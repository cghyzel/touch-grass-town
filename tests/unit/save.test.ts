import { describe, expect, it } from "vitest";
import { deserialize, serialize } from "../../src/storage";
import { SAVE_VERSION } from "../../src/core/state";
import { T0, game, give } from "./helpers";

describe("Persistence", () => {
  it("SAV-1: state survives a JSON round trip unchanged", () => {
    const s = game(9);
    give(s, "windmill", 2);
    s.frozen = [2];
    s.fever = true;
    s.grassHashes = ["abcdef0123456789"];
    expect(deserialize(serialize(s), T0)).toEqual(s);
  });

  it("SAV-2: partial saves are filled in from defaults", () => {
    const loaded = deserialize(
      JSON.stringify({ version: 2, growth: 7, settings: { focusMinutes: 40 } }),
      T0,
    );
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.growth).toBe(7);
    expect(loaded.settings.focusMinutes).toBe(40);
    expect(loaded.settings.breakMinutes).toBe(5);
    expect(loaded.timer.phase).toBe("idle");
    expect(loaded.town).toEqual(["cottage", "field"]);
  });

  it("SAV-2: a version 1 save keeps the player's habits and starts a new town", () => {
    const v1 = {
      version: 1,
      res: { gold: 900, wood: 5, food: 3, population: 9, sunlight: 4, focus: 7 },
      buildings: { hut: 3, farm: 2 },
      buildOrder: ["hut", "farm", "hut", "hut", "farm"],
      frozen: [4],
      damaged: [],
      warmth: 42,
      streak: 3,
      settings: { focusMinutes: 50, breakMinutes: 10 },
      grassHashes: ["1234567890abcdef"],
      log: [{ t: 1, text: "old", kind: "info" }],
      timer: { phase: "focus", startedAt: 5, endsAt: 10, completedFocus: 6 },
      rng: 77,
    };
    const s = deserialize(JSON.stringify(v1), T0);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.town).toEqual(["cottage", "field"]);
    expect(s.frozen).toEqual([]);
    expect(s.warmth).toBe(42);
    expect(s.streak).toBe(3);
    expect(s.settings).toMatchObject({ focusMinutes: 50, breakMinutes: 10 });
    expect(s.grassHashes).toEqual(["1234567890abcdef"]);
    expect(s.timer).toMatchObject({ phase: "focus", completedFocus: 6 });
    expect(s.log[0].text).toBe("old");
    expect(s).not.toHaveProperty("res");
    expect(s).not.toHaveProperty("buildOrder");
  });

  it("SAV-3: a corrupt save starts a new game", () => {
    const fresh = deserialize("{not json", T0);
    expect({ ...fresh, rng: 0 }).toEqual({ ...game(), rng: 0 });
    expect(deserialize(null, T0).town).toEqual(["cottage", "field"]);
    expect(deserialize("42", T0).growth).toBe(0);
  });
});
