import { seasonMultiplier, seasonOf } from "../core/seasons";
import type { BuildingId, GameState } from "../core/state";
import { updateSettings } from "../core/timer";
import { BUILDINGS, growthPerFocusMinute, nextBuilding, nextCost } from "../core/town";

export interface PanelHooks {
  changed: () => void;
  reset: () => void;
  requestNotifications: () => Promise<boolean>;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Town tab (UI-4): progress to the next building and what is speeding or slowing growth. */
export function renderTownPanel(root: HTMLElement, s: GameState): void {
  const next = nextBuilding(s);
  const cost = nextCost(s);
  const rate = growthPerFocusMinute(s);
  const season = seasonOf(s.warmth);
  const mods: { text: string; kind: "good" | "bad" | "" }[] = [];
  const sm = seasonMultiplier(season);
  if (sm !== 1) {
    const label = season === "deep" ? "Deep winter" : season[0].toUpperCase() + season.slice(1);
    mods.push({ text: `${label} ×${sm}`, kind: sm > 1 ? "good" : "bad" });
  }
  if (s.streak > 0)
    mods.push({
      text: `Grass streak ${s.streak} ×${(1 + 0.1 * Math.min(s.streak, 5)).toFixed(1)}`,
      kind: "good",
    });
  if (s.fever) mods.push({ text: "Fever ×0.5", kind: "bad" });
  const out = s.frozen.length + s.damaged.length;
  if (out) mods.push({ text: `${out} building(s) frozen or damaged`, kind: "bad" });
  if (!mods.length)
    mods.push({ text: "No modifiers: touch grass on breaks to build a streak", kind: "" });

  const tally = new Map<BuildingId, number>();
  for (const b of s.town) tally.set(b, (tally.get(b) ?? 0) + 1);

  root.innerHTML = `
    <div class="next" data-testid="next-building">
      <div class="emoji">${BUILDINGS[next].emoji}</div>
      <div>
        <div class="name">Next: ${BUILDINGS[next].name}</div>
        <div class="bar"><div style="width:${Math.min(100, (s.growth / cost) * 100)}%"></div></div>
        <div class="small-muted">${Math.floor(s.growth)} / ${cost} growth ·
          ${rate > 0 ? `+${rate.toFixed(2)} per minute of focus` : "growth has stopped in the deep cold"}</div>
      </div>
    </div>
    <div class="mods">${mods.map((m) => `<span class="mod ${m.kind}">${esc(m.text)}</span>`).join("")}</div>
    <div class="tally">${[...tally]
      .map(
        ([id, n]) =>
          `<span>${BUILDINGS[id].emoji} ${n} ${BUILDINGS[id].name}${n > 1 ? "s" : ""}</span>`,
      )
      .join("")}</div>
    <p class="help">The town builds itself while you <b>focus</b>. On every break, go outside and
    photograph real grass to keep it warm. Skip the grass and winter comes: growth slows, then
    stops, and buildings freeze until you get back outside.</p>`;
}

/** Chronicle tab. */
export function renderLog(
  root: HTMLElement,
  s: GameState,
  seen: { n: number; last: number },
): void {
  const last = s.log.at(-1)?.t ?? 0;
  if (seen.n === s.log.length && seen.last === last) return;
  seen.n = s.log.length;
  seen.last = last;
  if (!s.log.length) {
    root.innerHTML = `<p class="help">The chronicle is empty. Start a focus session!</p>`;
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

type NumKey = "focusMinutes" | "breakMinutes" | "longBreakMinutes" | "longBreakEvery";

/** Settings tab (TMR-7, SAV-5, UI-6). */
export function buildSettings(
  root: HTMLElement,
  s: () => GameState,
  hooks: PanelHooks,
  debug: boolean,
): void {
  const num = (id: string, label: string, key: NumKey) =>
    `<label for="${id}">${label}</label><input id="${id}" type="number" min="1" max="${
      key === "longBreakEvery" ? 12 : 120
    }" data-key="${key}" />`;
  root.innerHTML = `
    <div class="settings-grid">
      ${num("set-focus", "Focus minutes", "focusMinutes")}
      ${num("set-break", "Break minutes", "breakMinutes")}
      ${num("set-long", "Long break minutes", "longBreakMinutes")}
      ${num("set-every", "Long break every N focuses", "longBreakEvery")}
      <label for="set-sound">Chime when a timer ends</label><input id="set-sound" type="checkbox" />
      <label for="set-notify">Notify when a timer ends</label><input id="set-notify" type="checkbox" />
    </div>
    ${debug ? `<p class="help"><b>Debug mode:</b> a game minute lasts one second.</p>` : ""}
    <p><button class="btn secondary small" id="reset">Reset game</button></p>`;
  if (debug) {
    root.insertAdjacentHTML(
      "beforeend",
      `<div class="debug" data-testid="debug-panel">Debug
        <button class="btn small" data-warm="-10">−10 Warmth</button>
        <button class="btn small" data-warm="10">+10 Warmth</button>
        <button class="btn small" data-growth="20">+20 growth</button></div>`,
    );
  }

  const inputs = root.querySelectorAll<HTMLInputElement>("input[data-key]");
  const sync = () => {
    const st = s();
    inputs.forEach((i) => {
      if (document.activeElement !== i) i.value = String(st.settings[i.dataset.key as NumKey]);
    });
    root.querySelector<HTMLInputElement>("#set-sound")!.checked = st.settings.sound;
    root.querySelector<HTMLInputElement>("#set-notify")!.checked = st.settings.notifications;
  };
  inputs.forEach((i) =>
    i.addEventListener("change", () => {
      const v = Number(i.value);
      if (Number.isFinite(v)) updateSettings(s(), { [i.dataset.key!]: v });
      i.value = String(s().settings[i.dataset.key as NumKey]);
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
    if (confirm("Found a brand new town? Everything will be lost.")) {
      hooks.reset();
      sync();
    }
  });
  sync();
}
