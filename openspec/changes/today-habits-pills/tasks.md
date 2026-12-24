# Tasks

## 1. Web app

- [x] 1.1 `DayMark` gets a `sm` size (20 px). Verify: `npx vitest run src/app/habits`.
- [x] 1.2 `TodayStrip` draws pills (D1, D2), removes the stacked grid and "+N" (D3). Verify: the habits tests updated; `npm test`, `npm run check` in web/.
- [x] 1.3 Remove `web/src/proposals/today-habits-compact.stories.tsx`; refresh the strip's visual baselines. Verify: `npm run stories:check` or the ui-baselines workflow.

## 2. Docs and release

- [x] 2.1 `docs/habits.md` "Habits in Today", a row in `docs/design-decisions.md`; `make docs`, `make docs-check`.
- [x] 2.2 Changelog fragment `changelog.d/Changed/today-habits-pills.md`.
- [ ] 2.3 Shots at 1280 and 390 px, light and dark, before and after.
