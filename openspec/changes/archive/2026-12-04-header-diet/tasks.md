## 1. Project header

- [x] 1.1 Share and the display options as the header's two actions; progress in the menu; Public on Share; Filter…, Select tasks and Add a note in the menu; verified by `npx vitest run src/app/projectHeader.test.tsx src/app/publicLinks.test.tsx`
- [x] 1.2 The layout, the timeline's zoom and Columns in the display options (`DisplayPopover`, `ProjectDisplayLead`); verified by `npx vitest run src/app/projectCalendar.test.tsx src/app/fieldsList.test.tsx src/app/timelineView.test.tsx`
- [x] 1.3 An empty note draws no row; verified by `npx vitest run src/app/projectNote.test.tsx`
- [x] 1.4 The timeline's range on the grid's edge, no hint row; verified by `npx vitest run src/app/timelineView.test.tsx`

## 2. Other screens

- [x] 2.1 Calendar: Show completed tasks in the menu; verified by `npx vitest run src/app/calendarCompleted.test.tsx`
- [x] 2.2 Phone index pages: no bare count, one add, no empty tab, no table header, Pin in the menu; verified by `npx vitest run src/app/budget.test.tsx src/phone src/app/projectsView.test.tsx`
- [x] 2.3 Updates: one Filter menu, the project once per run; verified by `make shots SCREENS=updates`
- [x] 2.4 Reviews: no eyebrows, no icon tile, no badges, 44 px steps, Finish review at the end; verified by `npx vitest run src/app/review`
- [x] 2.5 Statistics: the period button in the header's row, no well; verified by `npx vitest run src/app/review/statsView.test.tsx src/app/review/statsEntries.test.tsx`

## 3. Checks

- [x] 3.1 `budget.test.tsx` and the audit's M2 fail on a crowded project header, a note row, a timeline row and the phone index pages; verified by `npx vitest run src/app/budget.test.tsx` and `node --test scripts/ux-audit/measure.test.mjs`
- [x] 3.2 Docs, changelog fragment and locales; verified by `make docs-check` and `make i18n-check`
- [x] 3.3 The parts of `make check` that run here (typecheck, lint, `npm test`, ui-lint, i18n-check, docs-check, openspec-validate, repo-check), the layout check at 390 px and the audit at 1280 px on the moved controls, and new story baselines from CI
