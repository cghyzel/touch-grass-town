# 🌱 Touch Grass Town

A pomodoro timer wrapped in an idle town-builder that only stays warm if you go
outside and **touch grass**.

**Play:** https://cghyzel.github.io/touch-grass-town/ (works best on a phone)

<img src="docs/demo.gif" width="320" alt="A focus session starting: the timer counts down while villagers walk the village and a new cottage is raised.">

## How it works

There is nothing to buy or manage. The medieval town builds itself.

- **Focus** for 25 minutes: the town grows, and a new building rises whenever enough
  growth has built up: cottages, fields, a well, a windmill, a smithy, a tavern, a
  market, a chapel and watchtowers. A hamlet becomes a village, a town, then a city.
- **Break** for 5 minutes: go outside and photograph real grass. The game checks
  that at least 10% of the photo is grass-green (from dry yellow-green to shaded
  blue-green), that it was taken during this break,
  and that it isn't a photo you've used before. Grass brings Warmth, and a streak of
  grass breaks makes the town grow up to 50% faster.
- **Skip the grass** and Warmth fades. Winter halves growth and brings hardship:
  collapsed roofs, fevers, blizzards. In deep winter growth stops and buildings
  freeze solid. Get back outside and the thaw mends everything.

Everything is saved in your browser's local storage; nothing is uploaded anywhere.
Photos are analysed on your device and never leave it.

## Install it

It's an installable web app (PWA) and works offline after the first visit. After your
first focus session it offers to install itself (or shows the steps on iPhone); you can
also install it any time from Settings.

- **Android (Chrome):** open the link, then tap **Install app** (or menu → _Add to Home screen_).
- **iPhone (Safari):** tap **Share** → **Add to Home Screen**. Notifications need iOS 16.4+
  and only work from the installed app. The installed app has its own save, separate from Safari.

When a new version is deployed, a banner offers to reload into it. Timer alerts only fire while
the app is open: phones pause web apps in the background.

## Spec-driven development

[`SPEC.md`](SPEC.md) is the source of truth. Every requirement has an ID such as
`TMR-3` or `GRS-6`, and every ID must appear in the name of at least one test.
`npm run spec:coverage` enforces this in CI. To change behaviour:

1. Edit `SPEC.md`.
2. Add or update tests named after the requirement IDs.
3. Change the code until the tests pass.

## Development

```sh
npm install
npm run dev          # http://localhost:5173/touch-grass-town/?debug=1
npm test             # unit tests (Vitest)
npm run test:e2e     # end-to-end tests (Playwright)
npm run spec:coverage
npm run lint
```

`?debug=1` makes a game minute last one second and adds Warmth and growth controls in Settings.
Debug mode uses its own save slot.

| Path          | What's there                                                           |
| ------------- | ---------------------------------------------------------------------- |
| `src/core/`   | Pure game rules: state, timer, economy, buildings, seasons, events     |
| `src/grass/`  | Photo analysis (green ratio, average hash) and a tiny EXIF date reader |
| `src/ui/`     | Canvas town renderer, panels, audio and notifications                  |
| `tests/unit/` | Vitest tests, one file per spec area                                   |
| `tests/e2e/`  | Playwright tests for the UI and persistence requirements               |

Pushes to `main` run lint, spec coverage, unit and end-to-end tests, then deploy to
GitHub Pages.

## License

[MIT](LICENSE) © 2026 [Chris Ghyzel](https://cghyzel.github.io/)
