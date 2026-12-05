# Tasks

## 1. The row

- [x] 1.1 `HabitPage.tsx`: a `data-habit-log` row at the top of the page body with Check in (or Done today, Check in early, Add N), Tiny version and Skip (Skip this day) on the conditions of design D2; the header has no actions; the menu drops Log the tiny version and Skip this day. Verify: `npm test -- habitsComplete` in web/ (a due habit shows the three and Tiny and Skip write their records; a kept habit shows Done today alone; a target habit has no Skip; the menu has neither).
- [x] 1.2 Look at the page at 1280 and 390 px, light and dark (`make shots SCREENS=habit`), before and after.

## 2. Docs and checks

- [x] 2.1 `docs/habit-days.md` names the row; `changelog.d/Changed/habit-log-options.md`. Verify: `make docs` and `make docs-check`.
- [x] 2.2 `npm run typecheck`, `npm run lint` and `npm run build` in web/, `make ui-lint`, `make openspec-validate`.
