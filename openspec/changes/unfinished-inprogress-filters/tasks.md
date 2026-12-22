## 1. Model and ordering

- [x] 1.1 Add `web/src/lib/taskViewFilters.ts` for per-view stored conditions, label-name grouping, deadline buckets, default deadline comparators and `filterTaskView`; cover the pure rules in `web/src/lib/taskViewFilters.test.ts`.
- [x] 1.2 Use the deadline comparators in `lib/listGroups.ts` `tasksForView`/`patchViewTasks` so Unfinished is most overdue first and In Progress is soonest first with undated tasks last.
- [x] 1.3 Filter the view's tasks in `useListModel` after its partition and expose the filter state, narrowed flag and clear/update actions.

## 2. Interface and rows

- [x] 2.1 Add `web/src/app/task-filters/TaskViewBar.tsx`, `TaskViewFilterPanel.tsx` and `TaskViewFilterSummary.tsx`: header search and filter buttons, panel conditions (projects, sections, assignee, fixed Type/Side labels plus others, deadline range, overdue buckets or due windows) and the active-filter summary with live result count and Clear filters.
- [x] 2.2 Wire the controls into `useListScreen`/`TaskListView` for Unfinished and In Progress, including the filtered-empty clear path and header result count.
- [x] 2.3 Show the required completion date in rows through `deadlineColumn` in `TaskRow`/`RowContext`, keeping the sidebar counts unchanged.
- [x] 2.4 Add `web/src/app/unfinishedFilters.test.tsx` for the controls, active summary, clear, sidebar count stability, due-window scenarios, default order and deadline column.

## 3. Docs, translations and checks

- [x] 3.1 Update `docs/built-in-views.md`; add `changelog.d/Added/unfinished-inprogress-filters.md` and this OpenSpec change.
- [x] 3.2 Refresh `web/src/locales/messages.json` with `node scripts/i18n/extract.mjs --write` and add the new strings to the catalogs (Simplified Chinese translated).
- [x] 3.3 Verify with targeted `npx vitest run`, `npx tsc --noEmit`, `npx eslint` and `node scripts/i18n-check.mjs`.

## Final verification

- [ ] Run the full upstream checks after review and resolve any findings.
