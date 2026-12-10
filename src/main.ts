import "./style.css";
import { submitGrassPhoto, REJECT_TEXT } from "./core/grass-rules";
import { changeWarmth, seasonOf, type Season } from "./core/seasons";
import { REAL_CLOCK, type Clock, type GameState } from "./core/state";
import { advance } from "./core/tick";
import { abandonFocus, endBreakEarly, startFocus } from "./core/timer";
import { analyzePhoto, drawPreview } from "./grass/capture";
import { GREEN_THRESHOLD } from "./grass/analyze";
import { deserialize, serialize } from "./storage";
import { chime, unlockAudio } from "./ui/audio";
import { notify, requestNotifications } from "./ui/notify";
import { buildSettings, renderLog, renderTownPanel, type PanelHooks } from "./ui/panels";
import { addGrowth, rankOf, villagers } from "./core/town";
import { renderTown } from "./ui/render-town";
import { setupPwa } from "./pwa";
import { setupInstall } from "./install";

const pwa = setupPwa();
const install = setupInstall();

const debug = new URLSearchParams(location.search).get("debug") === "1";
const clock: Clock = debug ? { minuteMs: 1000 } : REAL_CLOCK;
const SAVE_KEY = debug ? "touch-grass-town/save-debug" : "touch-grass-town/save";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

function load(): GameState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    /* blocked storage */
  }
  return deserialize(raw, Date.now());
}
function save(): void {
  try {
    localStorage.setItem(SAVE_KEY, serialize(state));
  } catch {
    /* full or blocked */
  }
}

let state = load();

const SEASON_LABEL: Record<Season, string> = {
  summer: "☀️ Summer",
  spring: "🌱 Spring",
  autumn: "🍂 Autumn",
  winter: "❄️ Winter",
  deep: "🥶 Deep winter",
};

// ---- Top bar ----
function renderTop(): void {
  $("#rank").textContent = `The ${rankOf(state.town.length)} of Touchgrass`;
  const cells: [string, string, string][] = [
    ["👥", String(villagers(state)), "villagers"],
    ["🏘️", String(state.town.length), "buildings"],
    ["🔥", String(state.streak), "streak"],
    ["🌿", String(state.grassTouched), "grass"],
    ["🍅", String(state.timer.completedFocus), "focuses"],
  ];
  $("#stats").innerHTML = cells
    .map(
      ([i, v, sub]) => `<div class="stat"><span>${i} <b>${v}</b></span><small>${sub}</small></div>`,
    )
    .join("");
  const season = seasonOf(state.warmth);
  document.body.dataset.season = season;
  $("#season").textContent = SEASON_LABEL[season];
  $("#warmth").dataset.value = state.warmth.toFixed(2);
  $("#warmth-num").textContent = `${Math.round(state.warmth)}°`;
  $("#thermo-fill").style.width = `${state.warmth}%`;

  const banner = $("#banner");
  const out = state.frozen.length + state.damaged.length;
  const msg =
    season === "deep"
      ? `Deep winter: growth has stopped. ${out} building(s) out of action. Touch grass!`
      : season === "winter"
        ? "Winter: the town grows at half speed."
        : "";
  banner.hidden = !msg;
  banner.textContent = msg;
}

// ---- Timer ----
const RING = 2 * Math.PI * 52;
let controlsKey = "";
function renderTimer(now: number): void {
  const t = state.timer;
  const ms =
    t.phase === "idle" ? state.settings.focusMinutes * clock.minuteMs : Math.max(0, t.endsAt - now);
  const total = t.phase === "idle" ? 1 : t.endsAt - t.startedAt;
  const secs = Math.ceil(ms / (clock.minuteMs / 60));
  $("#countdown").textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  $("#ring-fg").style.strokeDashoffset = String(t.phase === "idle" ? 0 : RING * (1 - ms / total));
  $("#phase-label").textContent =
    t.phase === "focus"
      ? "Focusing"
      : t.phase === "break"
        ? t.photoAccepted
          ? "Grass touched ✓"
          : t.isLong
            ? "Long break"
            : "Break: go outside"
        : "Ready";

  const key = `${t.phase}|${t.photoAccepted}`;
  if (key === controlsKey) return;
  controlsKey = key;
  const c = $("#controls");
  c.innerHTML = "";
  const button = (label: string, cls: string, fn: () => void) => {
    const b = document.createElement("button");
    b.className = `btn ${cls}`;
    b.textContent = label;
    b.addEventListener("click", () => {
      unlockAudio();
      fn();
      changed();
    });
    c.append(b);
    return b;
  };
  if (t.phase === "idle") button("Start focus", "", () => startFocus(state, Date.now(), clock));
  if (t.phase === "focus") button("Give up", "secondary", () => abandonFocus(state));
  if (t.phase === "break") {
    if (!t.photoAccepted) {
      const b = button("Touch grass", "grass", () => $<HTMLInputElement>("#grass-input").click());
      b.textContent = "Touch grass 📷";
      b.setAttribute("aria-label", "Touch grass");
    }
    button("End break", "secondary", () => endBreakEarly(state, Date.now()));
  }
}

// ---- Grass photo (UI-5, GRS-8) ----
const dialog = $<HTMLDialogElement>("#grass-dialog");
$("#grass-close").addEventListener("click", () => dialog.close());
$<HTMLInputElement>("#grass-input").addEventListener("change", async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  const verdict = $("#grass-verdict");
  const detail = $("#grass-detail");
  const preview = $<HTMLCanvasElement>("#grass-preview");
  try {
    const r = await analyzePhoto(file);
    drawPreview(preview, r);
    const now = Date.now();
    advance(state, now, clock);
    const res = submitGrassPhoto(state, r, now);
    const pct = `${Math.round(r.ratio * 100)}% green`;
    if (res.ok) {
      verdict.textContent = "🌿 You touched grass!";
      detail.textContent = `${pct}. +${res.warmth} Warmth, streak ${state.streak}.`;
    } else {
      verdict.textContent = REJECT_TEXT[res.reason];
      detail.textContent = `${pct} (${Math.round(GREEN_THRESHOLD * 100)}% needed).`;
    }
  } catch {
    preview.getContext("2d")!.clearRect(0, 0, preview.width, preview.height);
    verdict.textContent = "Couldn't read that image.";
    detail.textContent = "Try taking the photo again, as a JPEG or PNG.";
  }
  if (!dialog.open) dialog.showModal();
  changed();
});

// ---- Help tooltip (UI-7) ----
const helpBtn = $<HTMLButtonElement>("#help-btn");
const helpTip = $("#help-tooltip");
const helpOpen = () => helpBtn.getAttribute("aria-expanded") === "true";
function setHelp(open: boolean): void {
  helpTip.hidden = !open;
  helpBtn.setAttribute("aria-expanded", String(open));
}
helpBtn.addEventListener("click", () => setHelp(!helpOpen()));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && helpOpen()) setHelp(false);
});
document.addEventListener("pointerdown", (e) => {
  const target = e.target as Node;
  if (helpOpen() && !helpTip.contains(target) && !helpBtn.contains(target)) setHelp(false);
});

// ---- Tabs ----
document.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((tab) =>
  tab.addEventListener("click", () => {
    document.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((t) => {
      t.setAttribute("aria-selected", String(t === tab));
    });
    document.querySelectorAll<HTMLElement>('[role="tabpanel"]').forEach((p) => {
      p.hidden = p.dataset.panel !== tab.dataset.tab;
    });
  }),
);

const hooks: PanelHooks = {
  changed: () => changed(),
  reset: () => {
    state = deserialize(null, Date.now());
    controlsKey = "";
    changed();
  },
  requestNotifications,
};
const logSeen = { n: -1, last: -1 };
buildSettings($("#settings-panel"), () => state, hooks, debug);
$("#settings-panel").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>(
    "[data-warm],[data-growth],[data-sim-update],#install-app",
  );
  if (!b) return;
  if (b.dataset.simUpdate !== undefined) return pwa.showUpdate();
  if (b.id === "install-app") {
    install.openInstall();
    return update();
  }
  if (b.dataset.warm) changeWarmth(state, Number(b.dataset.warm), Date.now());
  else addGrowth(state, Number(b.dataset.growth), Date.now());
  changed();
});

// ---- Loop ----
function update(): void {
  const now = Date.now();
  for (const ev of advance(state, now, clock)) {
    if (now - ev.at > 5 * clock.minuteMs) continue; // stale, from while the app was closed
    if (state.settings.sound) chime(ev.phase === "focus" ? "focus" : "break");
    if (state.settings.notifications) {
      void notify(
        ev.phase === "focus" ? "Focus done — go touch grass! 🌱" : "Break's over",
        ev.phase === "focus"
          ? "Take a photo of real grass to warm your town."
          : "Ready for another focus?",
      );
    }
  }
  renderTop();
  renderTimer(now);
  renderTownPanel($("#town-panel"), state);
  renderLog($("#log-panel"), state, logSeen);
  install.render(state);
}
function changed(): void {
  update();
  save();
}

const canvas = $<HTMLCanvasElement>("#town");
function frame(t: number): void {
  renderTown(canvas, state, performance.timeOrigin + t);
  requestAnimationFrame(frame);
}

update();
requestAnimationFrame(frame);
setInterval(update, 250);
setInterval(save, 5000); // SAV-4
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") save();
  else update();
});
window.addEventListener("pagehide", save);
