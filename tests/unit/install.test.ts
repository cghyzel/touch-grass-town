import { describe, expect, it } from "vitest";
import { DISMISS_MS, installMode, shouldShowInstallBanner } from "../../src/core/install-rules";
import { T0 } from "./helpers";

const base = {
  installed: false,
  canInstall: true,
  completedFocus: 1,
  phase: "idle" as const,
  dismissedAt: null,
  now: T0,
};

describe("Install prompt", () => {
  it("PWA-6: Chromium with a stored install event uses the native prompt", () => {
    expect(installMode({ installed: false, hasPromptEvent: true, isIos: false })).toBe("prompt");
    expect(installMode({ installed: false, hasPromptEvent: false, isIos: false })).toBe("none");
  });

  it("PWA-7: iPhones and iPads that are not installed get instructions", () => {
    expect(installMode({ installed: false, hasPromptEvent: false, isIos: true })).toBe("ios");
    expect(installMode({ installed: true, hasPromptEvent: false, isIos: true })).toBe("none");
    expect(installMode({ installed: true, hasPromptEvent: true, isIos: false })).toBe("none");
  });

  it("PWA-8: shows only after a completed focus, outside focus, when installable", () => {
    expect(shouldShowInstallBanner(base)).toBe(true);
    expect(shouldShowInstallBanner({ ...base, completedFocus: 0 })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, phase: "focus" })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, phase: "break" })).toBe(true);
    expect(shouldShowInstallBanner({ ...base, installed: true })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, canInstall: false })).toBe(false);
  });

  it("PWA-8: 'Not now' hides the banner for 14 days", () => {
    expect(DISMISS_MS).toBe(14 * 24 * 60 * 60 * 1000);
    expect(shouldShowInstallBanner({ ...base, dismissedAt: T0 - 1000 })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, dismissedAt: T0 - DISMISS_MS + 1 })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, dismissedAt: T0 - DISMISS_MS })).toBe(true);
  });
});
