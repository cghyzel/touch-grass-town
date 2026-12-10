# 🌱 Touch Grass Town

A pomodoro timer wrapped in an idle town-builder that only stays warm if you go
outside and **touch grass**.

**Play:** https://cghyzel.github.io/touch-grass-town/ (works best on a phone)

## How it works

- **Focus** for 25 minutes: your town works twice as hard and you earn a Focus token.
- **Break** for 5 minutes: go outside and photograph real grass. The game checks
  that at least 35% of the photo is grass-green, that it was taken during this break,
  and that it isn't a photo you've used before. Grass brings Warmth and Sunlight.
- **Skip the grass** and Warmth fades. Winter halves production, huts burn wood,
  and hardship strikes: frozen wells, sickness, collapsed roofs. In deep winter
  buildings freeze solid. Get back outside and the thaw repairs everything.
- Spend Gold, Wood, Sunlight and Focus tokens on huts, farms, markets, parks and a
  Town hall that unlocks more.

Everything is saved in your browser's local storage; nothing is uploaded anywhere.
Photos are analysed on your device and never leave it.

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

`?debug=1` makes a game minute last one second and adds Warmth controls in Settings.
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
