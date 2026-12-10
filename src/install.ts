import { installMode, shouldShowInstallBanner, type InstallMode } from "./core/install-rules";
import type { GameState } from "./core/state";

const DISMISS_KEY = "touch-grass-town/install-dismissed";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function readDismissed(): number | null {
  try {
    const v = Number(localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** PWA-6 to PWA-8: the app's own install banner and the Settings "Install app" button. */
export function setupInstall() {
  const banner = document.querySelector<HTMLElement>("#install-banner")!;
  const text = banner.querySelector<HTMLElement>(".install-text")!;
  const installBtn = banner.querySelector<HTMLButtonElement>("[data-install]")!;
  const laterBtn = banner.querySelector<HTMLButtonElement>("[data-later]")!;

  let deferred: BeforeInstallPromptEvent | null = null;
  let installed = isStandalone();
  let dismissedAt = readDismissed();
  /** Shown on demand from Settings, regardless of the timing rules. */
  let forced = false;

  const mode = (): InstallMode =>
    installMode({ installed, hasPromptEvent: deferred !== null, isIos: isIos() });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // suppress the browser's mini-infobar; we show our own banner
    deferred = e as BeforeInstallPromptEvent;
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    forced = false;
  });

  async function promptInstall(): Promise<void> {
    const ev = deferred;
    if (!ev) return;
    deferred = null; // a prompt event can only be used once
    forced = false;
    banner.hidden = true;
    await ev.prompt();
    await ev.userChoice.catch(() => undefined);
  }

  installBtn.addEventListener("click", () => void promptInstall());
  laterBtn.addEventListener("click", () => {
    dismissedAt = Date.now();
    forced = false;
    try {
      localStorage.setItem(DISMISS_KEY, String(dismissedAt));
    } catch {
      /* ignore */
    }
    banner.hidden = true;
  });

  function render(s: GameState): void {
    const m = mode();
    const show =
      m !== "none" &&
      (forced ||
        shouldShowInstallBanner({
          installed,
          canInstall: true,
          completedFocus: s.timer.completedFocus,
          phase: s.timer.phase,
          dismissedAt,
          now: Date.now(),
        }));
    if (show) {
      const ios = m === "ios";
      const key = ios ? "ios" : "prompt";
      if (banner.dataset.mode !== key) {
        banner.dataset.mode = key;
        text.innerHTML = ios
          ? "Install it: tap <b>Share</b>, then <b>Add to Home Screen</b>"
          : "Install Touch Grass Town";
        installBtn.hidden = ios;
        laterBtn.textContent = ios ? "Got it" : "Not now";
      }
    }
    banner.hidden = !show;
    const settingsBtn = document.querySelector<HTMLButtonElement>("#install-app");
    if (settingsBtn) settingsBtn.hidden = m === "none";
  }

  /** Settings "Install app": open the dialog, or show the iPhone steps. */
  function openInstall(): void {
    if (mode() === "prompt") void promptInstall();
    else if (mode() === "ios") forced = true;
  }

  return { render, openInstall };
}
