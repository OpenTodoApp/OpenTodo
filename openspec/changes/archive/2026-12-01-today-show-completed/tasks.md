## 1. Display option

- [x] 1.1 `listDisplay.ts`: Today's `showCompleted`, read with the Done today default and stored as `today_done` (`shown` / `hidden`), cleared by Reset; Upcoming and the Inbox have none (`npm test -- listDisplay`)
- [x] 1.2 `useListModel.ts`, `useListDisplay.tsx`: the panel shows Completed tasks on Today; Reset is offered while Completed tasks differs from the mode's default or a day order is stored (`todayShowCompleted.test.tsx` "the display option")
- [x] 1.3 Today's menu keeps "Limit Today…" only; "Hide done today" removed from every catalog (`closedListToday.test.tsx`, `make i18n-check`)

## 2. Rule and counts

- [x] 2.1 Done today lists every task completed in the logical today, whatever its date, newest first, without yesterday's or a skipped occurrence; the day start applies; a recurring task by its completed occurrence (`todayShowCompleted.test.tsx` "which completed tasks are listed")
- [x] 2.2 Completed tasks shown on Today change neither the sidebar count nor the badge (`todayShowCompleted.test.tsx` "counts")

## 3. Docs and checks

- [x] 3.1 `docs/arrange-built-in-views.md` and `docs/today-limit.md`; `make docs`, `make docs-check`
- [x] 3.2 Story `screens-built-in-view-display--today` shows Completed tasks; changelog fragment `changelog.d/Added/today-show-completed.md`
- [x] 3.3 `npm run lint`, `npm run knip`, `npm run typecheck`, `make ui-lint`, `make openspec-validate`, `make bundle-budget`
