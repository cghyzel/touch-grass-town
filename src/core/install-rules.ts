import type { Phase } from "./state";

/** How long "Not now" hides the install banner (PWA-8). */
export const DISMISS_MS = 14 * 24 * 60 * 60 * 1000;

export type InstallMode = "prompt" | "ios" | "none";

/** PWA-6/7: which kind of install help this browser can get. */
export function installMode(o: {
  installed: boolean;
  hasPromptEvent: boolean;
  isIos: boolean;
}): InstallMode {
  if (o.installed) return "none";
  if (o.hasPromptEvent) return "prompt";
  return o.isIos ? "ios" : "none";
}

/** PWA-8: show only when installable, after a finished focus, outside focus, not recently dismissed. */
export function shouldShowInstallBanner(o: {
  installed: boolean;
  canInstall: boolean;
  completedFocus: number;
  phase: Phase;
  dismissedAt: number | null;
  now: number;
}): boolean {
  if (o.installed || !o.canInstall) return false;
  if (o.completedFocus < 1 || o.phase === "focus") return false;
  return o.dismissedAt === null || o.now - o.dismissedAt >= DISMISS_MS;
}
