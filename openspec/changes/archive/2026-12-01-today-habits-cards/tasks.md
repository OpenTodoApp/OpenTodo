# Tasks

## 1. The cards

- [x] 1.1 `TodayStrip` as a row of cards with `DayMark`, the measure and the whole card opening the habit; the kept tint with the surface ring (design D1). Verify: `habitsScreen.test.tsx`: a kept card is tinted and pressed with "4 of last 4", an amount habit's mark is named "Add one to Water", adds a step and fills by its share. Done: one new test; the existing strip tests (check in, open, Habits, take back, targets) pass unchanged. `contrast.test.ts` showed `hue-solid` on the section tint at 2.95:1 in one-light and rose-pine-dawn, hence the surface ring around the filled mark.
- [x] 1.2 `stripGrid`, the even grid, the "+N" link and the stacked cards (design D2, D3). Verify: `habitsScreen.test.tsx`: six wide cards at 950 px (seven habits: six and "+1"), three stacked and "+N" at 358 px, one at 200% text, never "+N" alone; the running app at 360, 390 and 1280 px, light and dark. Done: with seven habits in Chromium, one row at every width (six wide cards and "+1" at 1280 px, three stacked and "+4" at 360 and 390 px), no horizontal scroll, and the card's focus ring with the keyboard.
- [x] 1.3 The `Screens/Habits/TodayStrip` story with an amount habit, and its baselines. Verify: the UI baselines workflow renders it in every theme, light and dark, and at 360 px. Done: the story seeds an amount habit with three of eight glasses; the baselines come from the workflow run on this branch.

- [x] 1.4 Review fixes: the narrow "+N" link, the lined-up titles and the measure's span, a 16 px check in the large `DayMark`, the amount name as an ICU plural shared with `HabitRow` (`addStepName`), `habitStep` in `lib/habits.ts`, the font size read in the observer, the dark-only `hue-solid` on `raised` pair (`pairsFor`). Verify: `habitsScreen.test.tsx`, `contrast.test.ts` and `src/lib/theme` tests; `make i18n-check` with the two new messages in all 13 catalogs.

## 2. The whole

- [x] 2.1 `npm test` for the habits, `src/app` and `src/phone`, `npm run typecheck`, `npm run lint`, `make bundle-budget`, `make i18n-check`. Verify: they pass. Done: the habits, phone list and token tests pass; typecheck, lint and knip are clean; entry 98.5 of 148 KB, first load 688.0 of 712 KB; two new messages in all 13 catalogs.
- [x] 2.2 `docs/habits.md`, a changelog fragment, `ROADMAP.md`, `make docs` and `make docs-check`. Verify: they pass. Done: "Habits in Today" in `docs/habits.md` (600 words), `changelog.d/Changed/today-habits-cards.md`, the Habits area row in `ROADMAP.md`.
- [x] 2.3 `make openspec-validate` and `make repo-check`. Verify: they pass.
