import {
  BUILDINGS,
  activeCount,
  buy,
  canAfford,
  costOf,
  isUnlocked,
  townHallCost,
  upgradeTownHall,
  type Cost,
} from "../core/buildings";
import { BUILDING_IDS, type BuildingId, type GameState, type Resources } from "../core/state";
import { updateSettings } from "../core/timer";

export const RES_ICON: Record<keyof Resources, string> = {
  gold: "💰",
  wood: "🌲",
  food: "🍞",
  population: "👥",
  sunlight: "☀️",
  focus: "🎯",
};

export const fmt = (n: number) =>
  n >= 1e6
    ? `${(n / 1e6).toFixed(1)}M`
    : n >= 1e4
      ? `${(n / 1e3).toFixed(1)}k`
      : `${Math.floor(n)}`;

function costHtml(s: GameState, cost: Cost): string {
  return (Object.entries(cost) as [keyof Resources, number][])
    .map(
      ([k, v]) => `<span class="${s.res[k] >= v ? "" : "short"}">${RES_ICON[k]} ${fmt(v)}</span>`,
    )
    .join("");
}

export interface PanelHooks {
  changed: () => void;
  now: () => number;
  reset: () => void;
  requestNotifications: () => Promise<boolean>;
}

/** Build tab (UI-4). Rows are created once per unlock level and then updated in place. */
export class BuildPanel {
  private key = "";
  private state!: GameState;
  constructor(
    private root: HTMLElement,
    private hooks: PanelHooks,
  ) {}

  render(s: GameState): void {
    const unlocked = BUILDING_IDS.filter((id) => isUnlocked(s, id));
    const key = `${s.townHall}|${unlocked.join(",")}`;
    if (key !== this.key) {
      this.key = key;
      this.root.innerHTML = "";
      this.root.append(this.townHallCard());
      for (const id of unlocked) this.root.append(this.card(id));
      const locked = BUILDING_IDS.filter((id) => !isUnlocked(s, id));
      if (locked.length) {
        const note = document.createElement("p");
        note.className = "locked-note";
        const tier = Math.min(...locked.map((id) => BUILDINGS[id].tier));
        note.textContent = `🔒 ${locked
          .filter((id) => BUILDINGS[id].tier === tier)
          .map((id) => BUILDINGS[id].name)
          .join(", ")} unlock at Town hall tier ${tier}.`;
        this.root.append(note);
      }
    }
    this.update(s);
  }

  private townHallCard(): HTMLElement {
    const el = document.createElement("div");
    el.className = "card";
    el.dataset.testid = "build-townhall";
    el.innerHTML = `<div class="emoji">🏛️</div>
      <div><div class="name">Town hall</div><div class="desc"></div><div class="cost"></div></div>
      <button class="btn small">Upgrade</button>`;
    el.querySelector("button")!.addEventListener("click", () => {
      if (upgradeTownHall(this.state, this.hooks.now())) this.hooks.changed();
    });
    return el;
  }

  private card(id: BuildingId): HTMLElement {
    const def = BUILDINGS[id];
    const el = document.createElement("div");
    el.className = "card";
    el.dataset.testid = `build-${id}`;
    el.innerHTML = `<div class="emoji">${def.emoji}</div>
      <div><div class="name">${def.name} <span class="owned"></span></div>
      <div class="desc">${def.description}</div><div class="cost"></div></div>
      <button class="btn small">Build</button>`;
    el.querySelector("button")!.addEventListener("click", () => {
      if (buy(this.state, id, this.hooks.now())) this.hooks.changed();
    });
    return el;
  }

  private update(s: GameState): void {
    this.state = s;
    const th = this.root.querySelector<HTMLElement>('[data-testid="build-townhall"]')!;
    const next = townHallCost(s.townHall + 1);
    th.querySelector(".desc")!.textContent = next
      ? `Tier ${s.townHall} → ${s.townHall + 1}: unlocks buildings, +25% Gold`
      : `Tier ${s.townHall} (max). +${s.townHall * 25}% Gold`;
    th.querySelector(".cost")!.innerHTML = next ? costHtml(s, next) : "";
    const thBtn = th.querySelector("button")!;
    thBtn.disabled = !next || !canAfford(s, next);
    thBtn.hidden = !next;

    for (const id of BUILDING_IDS) {
      const el = this.root.querySelector<HTMLElement>(`[data-testid="build-${id}"]`);
      if (!el) continue;
      const cost = costOf(s, id);
      const active = activeCount(s, id);
      const owned = s.buildings[id];
      el.querySelector(".owned")!.textContent =
        `· Owned ${owned}${owned > active ? ` (${owned - active} out of action)` : ""}`;
      el.querySelector(".cost")!.innerHTML = costHtml(s, cost);
      el.querySelector("button")!.disabled = !canAfford(s, cost);
    }
  }
}

/** Log tab. */
export function renderLog(
  root: HTMLElement,
  s: GameState,
  lastRendered: { n: number; last: number },
): void {
  const last = s.log.at(-1)?.t ?? 0;
  if (lastRendered.n === s.log.length && lastRendered.last === last) return;
  lastRendered.n = s.log.length;
  lastRendered.last = last;
  if (!s.log.length) {
    root.innerHTML = `<p class="help">Nothing has happened yet. Start a focus session!</p>`;
    return;
  }
  root.innerHTML = "";
  for (const e of [...s.log].reverse()) {
    const row = document.createElement("div");
    row.className = `log-entry ${e.kind}`;
    const time = document.createElement("time");
    time.textContent = new Date(e.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const text = document.createElement("span");
    text.textContent = e.text;
    row.append(time, text);
    root.append(row);
  }
}

/** Settings tab (TMR-7, SAV-5). */
export function buildSettings(
  root: HTMLElement,
  s: () => GameState,
  hooks: PanelHooks,
  debug: boolean,
): void {
  const num = (
    id: string,
    label: string,
    key: "focusMinutes" | "breakMinutes" | "longBreakMinutes" | "longBreakEvery",
  ) =>
    `<label for="${id}">${label}</label><input id="${id}" type="number" min="1" max="${key === "longBreakEvery" ? 12 : 120}" data-key="${key}" />`;
  root.innerHTML = `
    <div class="settings-grid">
      ${num("set-focus", "Focus minutes", "focusMinutes")}
      ${num("set-break", "Break minutes", "breakMinutes")}
      ${num("set-long", "Long break minutes", "longBreakMinutes")}
      ${num("set-every", "Long break every N focuses", "longBreakEvery")}
      <label for="set-sound">Chime when a timer ends</label><input id="set-sound" type="checkbox" />
      <label for="set-notify">Notify when a timer ends</label><input id="set-notify" type="checkbox" />
    </div>
    <p class="help"><b>How to play.</b> Focus to make your town productive and earn Focus tokens.
    When a break starts, go outside and photograph real grass. Grass brings Warmth and Sunlight.
    Skip the grass and Warmth fades: winter brings cold, sickness and frozen buildings,
    until you get back outside. ${debug ? "<br><b>Debug mode:</b> a game minute lasts one second." : ""}</p>
    <p><button class="btn secondary small" id="reset">Reset game</button></p>`;
  if (debug) {
    root.insertAdjacentHTML(
      "beforeend",
      `<div class="debug" data-testid="debug-panel">Debug
        <button class="btn small" data-warm="-10">−10 Warmth</button>
        <button class="btn small" data-warm="10">+10 Warmth</button>
        <button class="btn small" data-gift>+500 everything</button></div>`,
    );
  }

  const inputs = root.querySelectorAll<HTMLInputElement>("input[data-key]");
  const sync = () => {
    const st = s();
    inputs.forEach((i) => {
      if (document.activeElement !== i)
        i.value = String(st.settings[i.dataset.key as keyof typeof st.settings]);
    });
    root.querySelector<HTMLInputElement>("#set-sound")!.checked = st.settings.sound;
    root.querySelector<HTMLInputElement>("#set-notify")!.checked = st.settings.notifications;
  };
  inputs.forEach((i) =>
    i.addEventListener("change", () => {
      const v = Number(i.value);
      if (Number.isFinite(v)) updateSettings(s(), { [i.dataset.key!]: v });
      i.value = String(s().settings[i.dataset.key as "focusMinutes"]);
      hooks.changed();
    }),
  );
  root.querySelector<HTMLInputElement>("#set-sound")!.addEventListener("change", (e) => {
    s().settings.sound = (e.target as HTMLInputElement).checked;
    hooks.changed();
  });
  root.querySelector<HTMLInputElement>("#set-notify")!.addEventListener("change", async (e) => {
    const box = e.target as HTMLInputElement;
    s().settings.notifications = box.checked && (await hooks.requestNotifications());
    box.checked = s().settings.notifications;
    hooks.changed();
  });
  root.querySelector("#reset")!.addEventListener("click", () => {
    if (confirm("Start a brand new town? Everything will be lost.")) {
      hooks.reset();
      sync();
    }
  });
  sync();
}
