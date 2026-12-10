# Touch Grass Town — Specification

This document is the source of truth for the game. Every requirement has an ID
(`AREA-n`). Every ID must be covered by at least one test whose name starts with
that ID (enforced by `scripts/check-spec-coverage.mjs` in CI). Change the spec
first, then the tests, then the code.

## 0. Concept

A pomodoro timer with a medieval town that grows by itself. There is nothing to
buy or manage: **focus** sessions make the town grow, and **breaks** are where it
gets its **Warmth**, because the player must go outside and photograph real grass.
Neglect the grass and the town slides into winter and hardship: growth slows, then
stops, and buildings freeze. Nothing is ever permanently destroyed; hardship is
undone when the player gets back outside.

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
  phase is `idle`, no completion bonus is given, and the completed focus count does
  not change. Growth already earned during that focus is kept.
- **TMR-7 Durations are configurable.** Focus, break and long-break minutes and the
  long-break interval can be changed in Settings. Values are whole numbers clamped
  to 1–120 minutes (interval 1–12). Changes apply to the next phase started.
- **TMR-8 Phase-end events.** Each phase that runs out of time produces a
  `phaseEnded` event (with the phase that ended and when) so the UI can play a chime
  and, if permitted, show a browser notification. Phases ended by the player
  (TMR-4 early end, TMR-6) produce no event.
- **TMR-9 Offline cap.** When the app resumes after a gap, at most 8 hours (480 game
  minutes) of simulation are applied. Any time beyond that is skipped, except that
  timer transitions (TMR-5) are still resolved.

## 2. Town growth (GRW)

- **GRW-1 A new town.** A new game starts with a Cottage and a Field, 60 Warmth,
  0 growth, a streak of 0 and no grass touched.
- **GRW-2 Growth comes from focus.** Growth points accrue only while the phase is
  `focus`: 1 per game minute, multiplied by the season multiplier (SEA-5), by
  ×(1 + 0.1 × min(streak, 5)) for the grass streak, and by ×0.5 during a fever
  (EVT-4). Nothing grows while idle or on a break.
- **GRW-3 Completion bonus.** When a focus completes, the town gains a flat 5 growth
  points.
- **GRW-4 Automatic building.** When growth reaches the cost of the next building,
  that building is raised automatically, its cost is subtracted, and this repeats
  while growth allows. The next building costs `10 + 3 × (buildings − 2)` points,
  where `buildings` is the current number of buildings.
- **GRW-5 Medieval progression.** After the starting Cottage and Field, buildings are
  raised in this order: Cottage, Well, Field, Cottage, Windmill, Cottage, Smithy,
  Field, Tavern, Cottage, Market, Cottage, Chapel, Field, Cottage, Watchtower; after
  that the cycle Cottage, Field, Cottage, Smithy, Cottage, Watchtower repeats.
- **GRW-6 Villagers.** The number of villagers is derived: 3 per active Cottage plus 1
  per other active building.
- **GRW-7 Rank.** The settlement's rank follows its building count: Hamlet (fewer
  than 6), Village (6–14), Town (15–29), City (30 or more). Reaching a new rank is
  logged.

## 3. Seasons and Warmth (SEA)

- **SEA-1 Range.** Warmth is always within 0–100.
- **SEA-2 Decay.** Warmth falls by 1 every 12 game minutes, in every phase.
- **SEA-3 Grass rewards.** An accepted grass photo (GRS-6) gives +25 Warmth, adds 1
  to the streak and adds 1 to the grass-touched count.
- **SEA-4 Missed grass.** When a break ends (by time or early) without an accepted
  photo, Warmth falls by 5 and the streak resets to 0.
- **SEA-5 Seasons.** Season is derived from Warmth, with a growth multiplier:
  Summer > 75 (×1.25); Spring 55–75 and Autumn 35–55 (×1); Winter < 35 (×0.5);
  Deep winter < 10 (×0, plus SEA-6).
- **SEA-6 Deep freeze.** When Warmth drops below 10, the newest active building
  freezes; another freezes every 30 game minutes spent in deep winter. The first
  Cottage never freezes.
- **SEA-7 Thaw.** When Warmth rises to 35 or above, all frozen and damaged buildings
  recover, all hardship effects end, and a log entry announces the thaw.
- **SEA-8 Never wiped.** No hardship removes buildings from the town.

## 4. Hardship events (EVT)

- **EVT-1 Winter only.** Events can only happen in winter (including deep winter).
  Each game minute of winter has a 5% chance of one event.
- **EVT-2 Deterministic.** Events use a seeded random generator stored in the save,
  so the same seed and inputs give the same events.
- **EVT-3 Collapsed roof.** The newest active building other than the first Cottage
  is damaged until the thaw (if there is none, a blizzard happens instead).
- **EVT-4 Fever.** Growth is halved until the thaw. A second fever has no extra
  effect (a blizzard happens instead).
- **EVT-5 Blizzard.** Half of the growth points saved toward the next building are
  lost.
- **EVT-6 Logged.** Every event adds an entry to the town log. The log keeps the
  newest 100 entries.

## 5. Grass check (GRS)

- **GRS-1 HSV.** Pixels are converted from RGB to HSV (hue 0–360, saturation and
  value 0–1).
- **GRS-2 Grass pixel.** A pixel is grass-green if hue is 55–180, saturation > 0.15
  and value is 0.10–0.97. The range covers dry yellow-green grass, blue-green
  grass and pale or shaded lawns.
- **GRS-3 Green ratio.** The photo is centre-cropped, scaled to 64×64 and passes the
  colour test if at least 10% of its pixels are grass-green.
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

## 6. Persistence (SAV)

- **SAV-1 Round trip.** The game state serialises to JSON and loads back unchanged.
- **SAV-2 Versioned.** Saves carry a version number. Loading a partial save fills in
  missing fields from defaults. Loading a version 1 save (the old building economy)
  keeps its settings, Warmth, streak, timer, photo hashes and log, and starts a new
  town.
- **SAV-3 Corrupt saves.** A save that cannot be parsed starts a new game instead of
  crashing.
- **SAV-4 Autosave.** The game saves to `localStorage` every 5 seconds and whenever the
  page is hidden.
- **SAV-5 Reset.** Settings has a reset that, after confirmation, starts a new game.

## 7. Interface (UI)

- **UI-1 Layout.** Mobile-first single page in a medieval style: a top bar with the
  town's rank, villagers, buildings, streak and grass count, and a Warmth thermometer
  showing the season; a canvas town in the middle; a bottom sheet with the timer ring
  and tabs for Town, Log and Settings.
- **UI-2 Timer controls.** Idle shows "Start focus"; focus shows the countdown and
  "Give up"; break shows the countdown, "Touch grass 📷" and "End break".
- **UI-3 Seasons drawn.** The town's sky and ground change palette with the season;
  winter shows falling snow; frozen buildings are tinted icy blue.
- **UI-4 Town tab.** Shows the next building and progress toward it, the current
  growth rate while focusing, and why growth is reduced (season, fever, streak).
  There are no purchase controls anywhere.
- **UI-5 Grass flow.** "Touch grass" opens the camera (file input with
  `capture="environment"`), runs the check and shows the result (GRS-8).
- **UI-6 Debug mode.** With `?debug=1`, a game minute lasts 1 second and a debug panel
  offers ±10 Warmth and +20 growth buttons (and "Simulate update", PWA-3).
- **UI-7 Help.** A "?" button in the top bar, labelled "How to play", opens a
  tooltip explaining the game: focus grows the town, each break needs a photo of real
  grass, a grass streak speeds growth, and skipping grass brings winter until the
  player gets back outside. The tooltip closes when the button is pressed again, on
  Escape, or on a tap anywhere outside it.
- **UI-8 Credit.** The help tooltip ends with "Made by Chris Ghyzel", linking to
  `https://cghyzel.github.io/` in a new tab (`rel="noopener"`).

## 8. Installable app (PWA)

- **PWA-1 Manifest.** The site serves a web app manifest named "Touch Grass Town"
  (short name "Grass Town") with `start_url` and `scope` set to the site's base path,
  `display: standalone`, theme and background colours matching the parchment style,
  and PNG icons at 192 and 512 pixels plus a 512-pixel maskable icon. An Apple touch
  icon (180 pixels) is linked for iOS.
- **PWA-2 Works offline.** A service worker caches the app's files. After one visit,
  the app loads and runs with no network connection.
- **PWA-3 Update prompt.** When a new version has been downloaded, a banner says
  "A new version is ready" with a "Reload" button that switches to it. The old
  version keeps running until the player chooses to reload. In debug mode (UI-6) a
  "Simulate update" button shows the banner.
- **PWA-4 Durable saves.** The app asks the browser to keep its storage persistent so
  the save is not cleared automatically.
- **PWA-5 Notifications through the service worker.** When notifications are enabled
  and permitted, timer-end notifications are shown through the service worker
  registration when one is active (required on Android), falling back to the page
  Notification API otherwise.
- **PWA-6 Install prompt.** When the browser offers installation (the
  `beforeinstallprompt` event), the app suppresses the browser's own mini-infobar and
  shows its own banner, "Install Touch Grass Town", with "Install" and "Not now".
  "Install" opens the browser's install dialog; the banner then hides whatever the
  player chose. The banner also hides once the app is installed (`appinstalled`).
- **PWA-7 iPhone instructions.** iOS Safari has no install event, so on an iPhone or
  iPad that is not running the installed app the banner instead says to tap Share,
  then "Add to Home Screen", with a "Got it" button.
- **PWA-8 Good timing, respected choices.** The install banner appears only after
  the player has completed at least one focus session, and never during a focus
  session. It never appears when the app is already running installed
  (`display-mode: standalone`). "Not now" / "Got it" hides it for 14 days. Settings
  shows an "Install app" button whenever installing is possible, which opens the
  install dialog or the iPhone instructions regardless of that choice.
