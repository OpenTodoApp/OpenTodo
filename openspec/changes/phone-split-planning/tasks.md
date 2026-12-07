# Tasks

## 1. The split

- [x] 1.1 `PlanSplit`, `setPlanSplitHost` and `usePlanSplitHost` in `calendar/PlanPanel.tsx`; `PlanPanel` portals its frame into the host when one is registered; `PanelFrame inline` (D1). Verify: `npx vitest run src/app/calendarPlanPanel.test.tsx`: at 390 px the list is inside `[data-plan-split]` in the calendar page and not fixed; after a switch to Month it is the covering sheet again.
- [x] 1.2 `CalendarView` wraps its grid in `PlanSplit` under its header: while the list is open and `useTapToPlace` holds, the list's half first, then the grid; `landscape:` side by side (D2). Verify: in Chromium at 390 by 844 px and 844 by 390 px on a seeded server the halves are as specified, nothing scrolls sideways, no console error (done 2026-12-05, screenshots looked at).

## 2. Tap and drag

- [x] 2.1 `useTapPlace` keeps the list open; focus returns into the in-page list (D3). Verify: the tests "a tap on a task, then on 14:30" (the list never leaves, focus on the next task) and "Cancel" (focus back on the task) in `calendarPlanPanel.test.tsx`.
- [x] 2.2 `PlanRow`: 44 px on a coarse pointer, `select-none`, no touch callout (D4). Verify: in Chromium with touch at 390 px, a hold on a list task and a move onto the hours plans it there with Undo (done 2026-12-05 with CDP touch events: the task left the Inbox list and showed in the grid, Undo offered). Not checked in a browser: a quick swipe scrolling the list (the drag layer's existing slop rule); WebKit and real phones.
- [x] 2.3 `scripts/ux-audit/drag-alternatives.json`: `sector-task` names the tap placement bar (D5). Verify: `npx vitest run src/lib/a11y/dragAlternatives.test.ts`.

## 3. Checks and docs

- [x] 3.1 Shots of the Day with the list open at 390 px, light and dark, and at 844 by 390 px, before and after, looked at. Verify: described in the pull request (the cloud session cannot attach images).
- [x] 3.2 `docs/phone-screens.md` "The calendar" says how to plan from a list on a phone; `changelog.d/Changed/phone-split-planning.md`. Verify: `make docs` and `make docs-check`.
- [x] 3.3 `npm run typecheck`, `npm run lint`, `npx vitest run` over the calendar, phone and a11y tests, `make openspec-validate`. Verify: all pass (38 files, 345 tests; one unrelated Settings test of `phoneAllScreens` timed out under load once and passes alone).

## 4. Trial

- [ ] 4.1 The owner plans an Inbox into a day on a real iPhone and Android phone, by tapping and by dragging. Verify: their findings fixed or recorded here.
