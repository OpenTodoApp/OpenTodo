# Tasks

## 1. The cards

- [ ] 1.1 `TodayStrip` as a row of cards with `DayMark`, the measure and the whole card opening the habit; the kept tint with the surface ring (design D1). Verify: `habitsScreen.test.tsx`: a kept card is tinted and pressed with "4 of 4", an amount habit's mark is named "Add 1 glasses to Water", adds a step and fills by its share.
- [ ] 1.2 `stripGrid`, the even grid, the "+N" card and the stacked cards (design D2, D3). Verify: `habitsScreen.test.tsx`: five wide cards at 950 px, four stacked at 358 px, two at 200% text; `node scripts/e2e-layout.mjs` with `ONLY=today` at 360, 390 and 1280 px.
- [ ] 1.3 The `Screens/Habits/TodayStrip` story with an amount habit, and its baselines. Verify: the UI baselines workflow renders it in every theme, light and dark, and at 360 px.

## 2. The whole

- [ ] 2.1 `npm test` for the habits, `src/app` and `src/phone`, `npm run typecheck`, `npm run lint`, `make bundle-budget`, `make i18n-check`. Verify: they pass.
- [ ] 2.2 `docs/habits.md`, a changelog fragment, `ROADMAP.md`, `make docs` and `make docs-check`. Verify: they pass.
- [ ] 2.3 `make openspec-validate` and `make repo-check`. Verify: they pass.
