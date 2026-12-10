import "./style.css";
import { submitGrassPhoto, REJECT_TEXT } from "./core/grass-rules";
import { housing, productionPerMinute } from "./core/economy";
import { changeWarmth, seasonOf, type Season } from "./core/seasons";
import { REAL_CLOCK, type Clock, type GameState } from "./core/state";
import { advance } from "./core/tick";
import { abandonFocus, endBreakEarly, startFocus } from "./core/timer";
import { analyzePhoto, drawPreview } from "./grass/capture";
import { deserialize, serialize } from "./storage";
import { chime, unlockAudio } from "./ui/audio";
import { notify, requestNotifications } from "./ui/notify";
import { BuildPanel, RES_ICON, buildSettings, fmt, renderLog, type PanelHooks } from "./ui/panels";
import { renderTown } from "./ui/render-town";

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
  const p = productionPerMinute(state);
  const rate = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}/m`;
  const r = state.res;
  const cells: [string, string, string][] = [
    [RES_ICON.gold, fmt(r.gold), rate(p.gold)],
    [RES_ICON.wood, fmt(r.wood), rate(p.wood)],
    [RES_ICON.food, fmt(r.food), rate(p.food - r.population * 0.5)],
    [RES_ICON.population, `${Math.floor(r.population)}/${housing(state)}`, "people"],
    [RES_ICON.sunlight, fmt(r.sunlight), `streak ${state.streak}`],
    [RES_ICON.focus, fmt(r.focus), "focus"],
  ];
  $("#resources").innerHTML = cells
    .map(
      ([i, v, sub]) => `<div class="res"><span>${i} <b>${v}</b></span><small>${sub}</small></div>`,
    )
    .join("");
  const season = seasonOf(state.warmth);
  document.body.dataset.season = season;
  $("#season").textContent = SEASON_LABEL[season];
  $("#warmth").dataset.value = state.warmth.toFixed(2);
  $("#warmth-num").textContent = `${Math.round(state.warmth)}°`;
  $("#thermo-fill").style.width = `${state.warmth}%`;

  const banner = $("#banner");
  const out = state.frozen.length + state.damaged.length + (state.wellsFrozen ? 1 : 0);
  const msg =
    season === "deep"
      ? `Deep winter: ${out} building(s) out of action. Touch grass!`
      : season === "winter"
        ? "Winter: production halved and huts burn wood."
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
            ? "Long break: go outside"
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
      detail.textContent = `${pct}. +${res.warmth} Warmth, +${res.sunlight} Sunlight.`;
    } else {
      verdict.textContent = REJECT_TEXT[res.reason];
      detail.textContent = `${pct} (35% needed).`;
    }
  } catch {
    preview.getContext("2d")!.clearRect(0, 0, preview.width, preview.height);
    verdict.textContent = "Couldn't read that image.";
    detail.textContent = "Try taking the photo again, as a JPEG or PNG.";
  }
  if (!dialog.open) dialog.showModal();
  changed();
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
  now: () => Date.now(),
  reset: () => {
    state = deserialize(null, Date.now());
    controlsKey = "";
    changed();
  },
  requestNotifications,
};
const buildPanel = new BuildPanel($("#build-panel"), hooks);
const logSeen = { n: -1, last: -1 };
buildSettings($("#settings-panel"), () => state, hooks, debug);
$("#settings-panel").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-warm],[data-gift]");
  if (!b) return;
  if (b.dataset.warm) changeWarmth(state, Number(b.dataset.warm), Date.now());
  else for (const k of ["gold", "wood", "food", "sunlight", "focus"] as const) state.res[k] += 500;
  changed();
});

// ---- Loop ----
function update(): void {
  const now = Date.now();
  for (const ev of advance(state, now, clock)) {
    if (now - ev.at > 5 * clock.minuteMs) continue; // stale, from while the app was closed
    if (state.settings.sound) chime(ev.phase === "focus" ? "focus" : "break");
    if (state.settings.notifications) {
      notify(
        ev.phase === "focus" ? "Focus done — go touch grass! 🌱" : "Break's over",
        ev.phase === "focus"
          ? "Take a photo of real grass to warm your town."
          : "Ready for another focus?",
      );
    }
  }
  renderTop();
  renderTimer(now);
  buildPanel.render(state);
  renderLog($("#log-panel"), state, logSeen);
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
