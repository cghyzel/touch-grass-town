import { registerSW } from "virtual:pwa-register";

/** PWA-2/3/4: register the service worker, offer updates, and ask for durable storage. */
export function setupPwa(): { showUpdate: () => void } {
  const banner = document.querySelector<HTMLElement>("#update-banner")!;
  let update: ((reloadPage?: boolean) => Promise<void>) | null = null;
  const showUpdate = () => {
    banner.hidden = false;
  };
  banner.querySelector("button")!.addEventListener("click", () => {
    if (update) void update(true);
    else location.reload();
  });
  if ("serviceWorker" in navigator) {
    update = registerSW({ immediate: true, onNeedRefresh: showUpdate });
  }
  navigator.storage?.persist?.().catch(() => undefined);
  return { showUpdate };
}
