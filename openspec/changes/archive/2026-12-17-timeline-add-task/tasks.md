## 1. Timeline

- [x] 1.1 `TimelineView` (`web/src/app/TimelineView.tsx`): a "+" on each section heading when `add` is set; from 768 px a `SectionQuickAdd` row under the heading, below it `requestQuickAddSheet`; arrows hidden while it is open (vitest `src/app/timelineView.test.tsx`: add to Flights with a date, a viewer gets no "+")
- [x] 1.2 `TaskListView` passes `add` when the project's tasks are editable (vitest `src/app/quickAddSheet.test.tsx`: the sheet on a phone)

## 2. Check

- [x] 2.1 `vitest` of the timeline and quick add sheet, `npm run build`, `make bundle-budget`, `make openspec-validate`, `make docs-check`
