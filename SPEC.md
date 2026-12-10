# Touch Grass Town — Specification

This document is the source of truth for the game. Every requirement has an ID
(`AREA-n`). Every ID must be covered by at least one test whose name starts with
that ID (enforced by `scripts/check-spec-coverage.mjs` in CI). Change the spec
first, then the tests, then the code.

## 0. Concept

A pomodoro timer wrapped in an idle town-builder. Focus sessions make the town
productive. Breaks are where the town gets its **Warmth**: the player must go
outside and photograph real grass. Neglect the grass and the town slides into
winter and hardship. Nothing is ever permanently destroyed; hardship is undone
when the player gets back outside.

### Glossary

- **Game minute** — 60 000 ms of wall-clock time (1 000 ms in debug mode, see UI-6).
  All rates below are per game minute.
- **Phase** — the timer's state: `idle`, `focus` or `break`.
- **Active building** — a building that is not frozen or damaged.

## 1. Timer (TMR)

- **TMR-1 Start focus.** Given the phase is `idle`, when the player starts focus at
  time `t`, then the phase is `focus`, `startedAt = t` and
  `endsAt = t + focusMinutes` (default 25).
- **TMR-2 Focus completes into a break.** Given a focus phase, when time reaches
  `endsAt`, then the focus is counted as completed and a break starts at exactly
  that `endsAt` (not at the time the app noticed).
- **TMR-3 Break lengths.** A break lasts `breakMinutes` (default 5). Every
  `longBreakEvery`-th completed focus (default 4) is followed by a long break of
  `longBreakMinutes` (default 15).
- **TMR-4 Break ends to idle.** Given a break phase, when time reaches `endsAt`, or
  the player ends the break early, then the phase is `idle`.
- **TMR-5 Timestamp-based.** The timer is derived from stored timestamps, not from
  counting intervals. Given the app was closed or suspended across one or more phase
  ends, when it resumes, then every missed transition is applied in order at its
  true time.
- **TMR-6 Abandon focus.** Given a focus phase, when the player abandons it, then the
  phase is `idle`, no completion bonus or Focus token is given, and the completed
  focus count does not change.
- **TMR-7 Durations are configurable.** Focus, break and long-break minutes and the
  long-break interval can be changed in Settings. Values are whole numbers clamped
  to 1–120 minutes (interval 1–12). Changes apply to the next phase started.
- **TMR-8 Phase-end events.** Each phase that runs out of time produces a
  `phaseEnded` event (with the phase that ended and when) so the UI can play a chime
  and, if permitted, show a browser notification. Phases ended by the player
  (TMR-4 early end, TMR-6) produce no event.

## 2. Economy (ECO)

- **ECO-1 Resources.** The player has Gold, Wood, Food, Population, Sunlight and
  Focus tokens. A new game starts with 30 Gold, 20 Wood, 20 Food, 2 Population,
  0 Sunlight, 0 Focus tokens, 1 Hut, 1 Farm and 60 Warmth.
- **ECO-2 Production.** Per game minute, each active building produces:
  Farm +3 Food; Lumber mill +2 Wood; Market +3 Gold; Bakery +4 Food and +1 Gold.
  Each villager pays +0.2 Gold.
- **ECO-3 Multipliers.** Production is multiplied by:
  ×(1 + 0.1 per active Well); ×(1 + 0.25 per Town hall tier) for Gold only;
  ×2 while the phase is `focus`; and the season multiplier (SEA-5).
- **ECO-4 Food and population.** Each villager eats 0.5 Food per game minute. If Food
  runs out, Food stays at 0 and Population falls by 0.5 per game minute. If Food is
  above 0, Population is below housing capacity and it is not winter, Population
  grows by 0.5 per game minute (×2 in summer), up to capacity. Each active Hut gives
  4 housing.
- **ECO-5 Floors.** No resource ever goes below 0, and Population never goes below 1.
- **ECO-6 Focus completion bonus.** When a focus completes, the player gains
  1 Focus token and `round(focusMinutes × (1 + 0.5 × townHallTier))` Gold.
- **ECO-7 Offline cap.** When the app resumes after a gap, at most 8 hours (480 game
  minutes) of simulation are applied. Any time beyond that is skipped, except that
  timer transitions (TMR-5) are still resolved.

## 3. Buildings (BLD)

- **BLD-1 Catalogue and base costs.**

  | Building    | Base cost                        | Unlocked at Town hall tier |
  |-------------|----------------------------------|----------------------------|
  | Hut         | 15 Gold, 10 Wood                 | 0 |
  | Farm        | 20 Gold, 5 Wood                  | 0 |
  | Lumber mill | 25 Gold                          | 0 |
  | Market      | 40 Gold, 20 Wood                 | 1 |
  | Well        | 60 Gold, 40 Wood                 | 1 |
  | Park        | 100 Gold, 30 Wood, 2 Sunlight    | 1 |
  | Bakery      | 80 Gold, 40 Wood                 | 2 |

- **BLD-2 Cost scaling.** A building's cost is `ceil(base × 1.15^owned)` for each
  resource, where `owned` counts every building of that type, including frozen and
  damaged ones.
- **BLD-3 Buying.** A purchase succeeds only if the building is unlocked and the
  player can afford every resource; then the cost is deducted, the count goes up by
  one and the building is appended to the build order. Otherwise nothing changes.
- **BLD-4 Town hall tiers.** The Town hall has tiers 0–3 and is upgraded, not
  stacked. Tier costs (Focus tokens and Sunlight are consumed):
  tier 1: 100 Gold, 50 Wood, 2 Focus, 1 Sunlight;
  tier 2: 400 Gold, 200 Wood, 6 Focus, 4 Sunlight;
  tier 3: 1500 Gold, 800 Wood, 12 Focus, 10 Sunlight.
- **BLD-5 Parks slow the cold.** Each active Park reduces Warmth decay by 15%, down
  to at most a 60% reduction.

## 4. Seasons and Warmth (SEA)

- **SEA-1 Range.** Warmth is always within 0–100.
- **SEA-2 Decay.** Warmth falls by 1 every 12 game minutes, reduced by Parks (BLD-5).
- **SEA-3 Grass rewards.** An accepted grass photo (GRS-6) gives +25 Warmth, adds 1
  to the streak, and gives `1 + min(2, floor(streak / 3))` Sunlight (using the new
  streak).
- **SEA-4 Missed grass.** When a break ends (by time or early) without an accepted
  photo, Warmth falls by 5 and the streak resets to 0.
- **SEA-5 Seasons.** Season is derived from Warmth:
  Summer > 75 (production ×1.25); Spring 55–75 and Autumn 35–55 (×1);
  Winter < 35 (×0.5); Deep winter < 10 (×0.5, plus SEA-7).
- **SEA-6 Winter upkeep.** In winter each Hut burns 0.5 Wood per game minute. If
  there is not enough Wood, Wood stays at 0 and Population falls by 0.5 per game
  minute.
- **SEA-7 Deep freeze.** When Warmth drops below 10, the newest active building in
  the build order freezes and stops producing; another freezes every 30 game minutes
  spent in deep winter. The first Hut and the Town hall never freeze.
- **SEA-8 Thaw.** When Warmth rises to 35 or above, all frozen and damaged buildings
  recover, all hardship effects end, and a log entry announces the thaw.
- **SEA-9 Never wiped.** No hardship removes buildings from the player's count.

## 5. Hardship events (EVT)

- **EVT-1 Winter only.** Events can only happen in winter. Each game minute of winter
  has a 5% chance of one event.
- **EVT-2 Deterministic.** Events use a seeded random generator stored in the save,
  so the same seed and inputs give the same events.
- **EVT-3 Frozen well.** All Wells are disabled until the thaw.
- **EVT-4 Sickness.** Population falls by 20% (never below 1).
- **EVT-5 Collapsed roof.** One active Hut other than the first becomes damaged until
  the thaw (if there is none, a sickness happens instead).
- **EVT-6 Logged.** Every event adds an entry to the town log. The log keeps the
  newest 100 entries.

## 6. Grass check (GRS)

- **GRS-1 HSV.** Pixels are converted from RGB to HSV (hue 0–360, saturation and
  value 0–1).
- **GRS-2 Grass pixel.** A pixel is grass-green if hue is 65–170, saturation > 0.25
  and value is 0.15–0.95.
- **GRS-3 Green ratio.** The photo is scaled to 64×64 and passes the colour test if at
  least 35% of its pixels are grass-green.
- **GRS-4 Average hash.** Each photo gets a 64-bit average hash: scale to 8×8
  greyscale, then set a bit for each pixel brighter than the mean.
- **GRS-5 No re-use.** A photo is rejected as a duplicate if its hash is within a
  Hamming distance of 5 of any of the last 50 accepted photos.
- **GRS-6 Acceptance rules.** A photo is accepted only if all hold: the phase is
  `break`; no photo has been accepted in this break yet; it was taken no earlier than
  30 seconds before the break started; it passes GRS-3; and it is not a duplicate.
  The rejection reason is reported to the player.
- **GRS-7 Taken time.** The taken time is the JPEG EXIF `DateTimeOriginal` (or
  `DateTime`) read as local time; if there is none, the file's `lastModified`.
- **GRS-8 Feedback.** The player sees the green percentage and a preview of the photo
  with the grass-green pixels highlighted.

## 7. Persistence (SAV)

- **SAV-1 Round trip.** The game state serialises to JSON and loads back unchanged.
- **SAV-2 Versioned.** Saves carry a version number. Loading an older or partial save
  fills in missing fields from defaults.
- **SAV-3 Corrupt saves.** A save that cannot be parsed starts a new game instead of
  crashing.
- **SAV-4 Autosave.** The game saves to `localStorage` every 5 seconds and whenever the
  page is hidden.
- **SAV-5 Reset.** Settings has a reset that, after confirmation, starts a new game.

## 8. Interface (UI)

- **UI-1 Layout.** Mobile-first single page: a top bar with resources and a Warmth
  thermometer showing the season; a canvas town in the middle; a bottom sheet with
  the timer ring and tabs for Build, Log and Settings.
- **UI-2 Timer controls.** Idle shows "Start focus"; focus shows the countdown and
  "Give up"; break shows the countdown, "Touch grass 📷" and "End break".
- **UI-3 Seasons drawn.** The town's sky and ground change palette with the season;
  winter shows falling snow; frozen buildings are tinted icy blue.
- **UI-4 Build tab.** Lists unlocked buildings with their current cost and disables
  those the player cannot afford.
- **UI-5 Grass flow.** "Touch grass" opens the camera (file input with
  `capture="environment"`), runs the check and shows the result (GRS-8).
- **UI-6 Debug mode.** With `?debug=1`, a game minute lasts 1 second and a debug panel
  offers ±10 Warmth buttons.
