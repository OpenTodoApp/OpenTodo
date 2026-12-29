# Tasks

## 1. One sheet

- [x] 1.1 `ScheduleSheetDrawContext` in `rowDraw.ts`; `RowScheduleHost` draws it when given; `PhoneChrome` gives `TaskDateSheet` in schedule mode (D1). Verify: the test "Schedule… opens the date sheet the swipe opens; a day is one tap and one Rescheduled step" in `src/phone/phoneLists.test.tsx` (fails without the context).
- [x] 1.2 `TaskDateSheet` schedule mode: Someday, the slot choices from `useSlotChoices`, a picked day as one Rescheduled step that unparks (D2). Verify: the tests "a day picked for a parked task brings it back from Someday in the same step" and "offers today's slots under the month and adds the task to one" in `src/phone/phoneLists.test.tsx`; `src/app/rowSwipe.test.tsx` (the list sheet from 768 px) passes unchanged.

## 2. Checks

- [x] 2.1 `npm run typecheck`, `npm run lint`, `npx vitest run src/phone src/app/rowSwipe.test.tsx`, `npm run build` in `web/`. Verify: all pass (`phoneAllScreens` "Settings" timed out once under a full parallel run and passes alone; unrelated).
- [x] 2.2 `openspec validate --all --strict`, `make docs-check`. Verify: pass.
- [x] 2.3 Look at the sheet opened from the menu at 390 px in light and dark. Verify: screenshots looked at (Chromium, 390 by 844 px with touch, light and dark, seeded preview; done 2026-12-05).

## 3. Docs and release notes

- [x] 3.1 `docs/phone-screens.md` says Schedule… opens the date sheet; `changelog.d/Changed/phone-one-date-sheet.md`. Verify: `make docs-check`.
- [ ] 3.2 Device check in the iOS app (after the merge; a cloud session has no phone). Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
