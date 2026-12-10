import { describe, expect, it } from "vitest";
import { deserialize, serialize } from "../../src/storage";
import { SAVE_VERSION } from "../../src/core/state";
import { T0, game, give } from "./helpers";

describe("Persistence", () => {
  it("SAV-1: state survives a JSON round trip unchanged", () => {
    const s = game(9);
    give(s, "lumber", 2);
    s.frozen = [2];
    s.grassHashes = ["abcdef0123456789"];
    expect(deserialize(serialize(s), T0)).toEqual(s);
  });

  it("SAV-2: older or partial saves are filled in from defaults", () => {
    const loaded = deserialize(
      JSON.stringify({ res: { gold: 5 }, settings: { focusMinutes: 40 } }),
      T0,
    );
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.res.gold).toBe(5);
    expect(loaded.res.wood).toBe(20);
    expect(loaded.settings.focusMinutes).toBe(40);
    expect(loaded.settings.breakMinutes).toBe(5);
    expect(loaded.timer.phase).toBe("idle");
    expect(loaded.buildOrder).toEqual(["hut", "farm"]);
  });

  it("SAV-3: a corrupt save starts a new game", () => {
    const fresh = deserialize("{not json", T0);
    expect({ ...fresh, rng: 0 }).toEqual({ ...game(), rng: 0 });
    expect(deserialize(null, T0).res.gold).toBe(30);
    expect(deserialize("42", T0).res.gold).toBe(30);
  });
});
