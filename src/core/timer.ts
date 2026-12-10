import { focusBonus } from "./economy";
import { changeWarmth } from "./seasons";
import { addLog, type Clock, type GameState, type Phase, type Settings } from "./state";

export interface PhaseEndedEvent {
  type: "phaseEnded";
  phase: Phase;
  at: number;
}
export type GameEvent = PhaseEndedEvent;

export function startFocus(s: GameState, now: number, clock: Clock): void {
  if (s.timer.phase !== "idle") return;
  s.timer.phase = "focus";
  s.timer.startedAt = now;
  s.timer.endsAt = now + s.settings.focusMinutes * clock.minuteMs;
  s.timer.photoAccepted = false;
  s.timer.isLong = false;
}

export function abandonFocus(s: GameState): void {
  if (s.timer.phase !== "focus") return;
  s.timer.phase = "idle";
}

export function endBreakEarly(s: GameState, now: number): void {
  if (s.timer.phase !== "break") return;
  finishBreak(s, now);
}

function finishBreak(s: GameState, at: number): void {
  s.timer.phase = "idle";
  if (!s.timer.photoAccepted) {
    s.streak = 0;
    addLog(s, at, "No grass was touched this break. The town grows colder.", "bad");
    changeWarmth(s, -5, at);
  }
}

/** Resolve the current phase at its endsAt (TMR-2, TMR-4). */
export function completePhase(s: GameState, clock: Clock): GameEvent {
  const at = s.timer.endsAt;
  const phase = s.timer.phase;
  if (phase === "focus") {
    s.timer.completedFocus += 1;
    s.res.focus += 1;
    const bonus = focusBonus(s);
    s.res.gold += bonus;
    addLog(s, at, `Focus complete! +1 Focus token, +${bonus} Gold. Now go touch grass.`, "good");
    const isLong = s.timer.completedFocus % s.settings.longBreakEvery === 0;
    s.timer.phase = "break";
    s.timer.startedAt = at;
    s.timer.endsAt =
      at + (isLong ? s.settings.longBreakMinutes : s.settings.breakMinutes) * clock.minuteMs;
    s.timer.photoAccepted = false;
    s.timer.isLong = isLong;
  } else if (phase === "break") {
    finishBreak(s, at);
  }
  return { type: "phaseEnded", phase, at };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));

export function updateSettings(s: GameState, patch: Partial<Settings>): void {
  const next = { ...s.settings, ...patch };
  next.focusMinutes = clamp(next.focusMinutes, 1, 120);
  next.breakMinutes = clamp(next.breakMinutes, 1, 120);
  next.longBreakMinutes = clamp(next.longBreakMinutes, 1, 120);
  next.longBreakEvery = clamp(next.longBreakEvery, 1, 12);
  s.settings = next;
}
