## 1. Task page

- [x] 1.1 `useTaskFacts`: `shows`, `offers`, `add`, focus back to Add for a fact that is not optional; verified by `npx vitest run src/app/taskPage.test.tsx`
- [x] 1.2 `TaskFacts`: set facts only, no headings, labels as a row, one `AddFactMenu`; the stacked branch removed; verified by `npx vitest run src/app/taskPage.test.tsx src/app/task-detail/energy.test.tsx`
- [x] 1.3 `budget.test.tsx` counts every fact row and fails on a quiet row; verified by `npx vitest run src/app/budget.test.tsx` (and failing against the old column)

## 2. Phone task page

- [x] 2.1 `PhoneTaskPage` and `PhoneTaskView`: set facts only, one Add row with Attach; chips removed; verified by `npx vitest run src/phone/phoneScreens.test.tsx src/phone/phoneCalm.test.tsx`
- [x] 2.2 Stories (`Phone/Design/Task page`, `Phone/Components/Facts`, `Task/Facts`) follow; verified by `make ui-lint` and the visual baselines

## 3. History

- [x] 3.1 `toVersions` marks the creating version and hides bookkeeping; `HistoryTab` draws it as one line; verified by `npx vitest run src/lib/historyVersions.test.ts src/app/task-detail/historyTab.test.tsx`

## 4. Docs, copy and scripts

- [x] 4.1 `docs/interface-guide.md`, `docs/task-panel.md`, `docs/task-history.md`; verified by `make docs && make docs-check`
- [x] 4.2 Locales ("Created by you" added, "More properties" and "Edit labels" removed); verified by `make i18n-check`
- [x] 4.3 `layout-screens.mjs` (task-history overlay, openProperty) and `docs-screenshots.mjs`; verified by `make shots SCREENS=project:task-history`
- [x] 4.4 Changelog fragment `changelog.d/Changed/task-facts-set-only.md`

## 5. Check

- [x] 5.1 Before and after shots of task-repeating, project:task-history and inbox:task-detail at 1280 and 390, light and dark; `npm test` and `npm run build` in web/
