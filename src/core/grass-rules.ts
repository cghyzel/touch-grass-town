import { isDuplicate, passesColour } from "../grass/analyze";
import { changeWarmth } from "./seasons";
import { addLog, type GameState } from "./state";

export interface PhotoCheck {
  ratio: number;
  hash: string;
  takenAt: number;
}
export type RejectReason = "not-break" | "already-accepted" | "too-old" | "not-green" | "duplicate";
export type PhotoResult =
  { ok: true; warmth: number; sunlight: number } | { ok: false; reason: RejectReason };

export const PHOTO_SLACK_MS = 30_000;
export const HASH_MEMORY = 50;
export const GRASS_WARMTH = 25;

export const REJECT_TEXT: Record<RejectReason, string> = {
  "not-break": "Grass only counts during a break.",
  "already-accepted": "You already touched grass this break. Enjoy it!",
  "too-old": "That photo was taken before this break. Take a fresh one outside.",
  "not-green": "That doesn't look like enough grass. Get closer to the green!",
  duplicate: "That's a photo we've seen before. Find some fresh grass.",
};

/** GRS-6 acceptance rules and SEA-3 rewards. */
export function submitGrassPhoto(s: GameState, photo: PhotoCheck, now: number): PhotoResult {
  if (s.timer.phase !== "break") return { ok: false, reason: "not-break" };
  if (s.timer.photoAccepted) return { ok: false, reason: "already-accepted" };
  if (photo.takenAt < s.timer.startedAt - PHOTO_SLACK_MS) return { ok: false, reason: "too-old" };
  if (!passesColour(photo.ratio)) return { ok: false, reason: "not-green" };
  if (isDuplicate(photo.hash, s.grassHashes)) return { ok: false, reason: "duplicate" };

  s.timer.photoAccepted = true;
  s.grassHashes.push(photo.hash);
  if (s.grassHashes.length > HASH_MEMORY)
    s.grassHashes.splice(0, s.grassHashes.length - HASH_MEMORY);
  s.streak += 1;
  const sunlight = 1 + Math.min(2, Math.floor(s.streak / 3));
  s.res.sunlight += sunlight;
  addLog(
    s,
    now,
    `You touched grass! +${GRASS_WARMTH} Warmth, +${sunlight} Sunlight (streak ${s.streak}).`,
    "good",
  );
  changeWarmth(s, GRASS_WARMTH, now);
  return { ok: true, warmth: GRASS_WARMTH, sunlight };
}
