## 1. Loading

- [x] 1.1 Day, Week and Month keep their grid's frame while the tasks are read and leave out the load figures, slots, the lane's word and "Nothing planned."; verified by early-* shots taken with the local task read held back, at 1280 and 390 px, and `npx vitest run src/app/calendarView.test.tsx src/app/monthView.test.tsx`

## 2. Focus

- [x] 2.1 One base focus ring for elements without their own, the composer frame's field focus, the tab panel's rounded ring; verified by `make shots` of inbox:task-detail, inbox:bulk-toast and inbox:assistant (token ring, no black or white box) and `make ui-lint`
- [x] 2.2 An overlay skips a danger button when it picks focus on open; the date sheet's Clear is `danger`; verified by `npx vitest run src/ui/overlay/sheetFocus.test.tsx` and the project:when-popover shot at 390 px (focus on Today)

## 3. Actions and buttons

- [x] 3.1 Bulk toast counts what changed, "Nothing to change" without Undo when nothing did; verified by `npx vitest run src/lib/bulk.test.ts` and a Playwright check (priority 2 on two tasks: "Priority 2 set on 2 tasks · Undo", Undo restores)
- [x] 3.2 Disabled primary loses the accent; verified by the project:share shot in the dark theme

## 4. Counts and markers

- [x] 4.1 The Inbox header and the daily check use `useInboxCount()`; the phone's Process button has no number; verified by `npx vitest run src/app/inboxSplit.test.tsx src/phone/phoneListParts.test.tsx`
- [x] 4.2 Tab bar and bell show one accent dot; verified by `npx vitest run src/phone/phoneDelight.test.tsx src/app/notificationBell.test.tsx`

## 5. Layout

- [x] 5.1 Row cells end a cut value in an ellipsis; verified by the today and review-daily shots at 1280 px
- [x] 5.2 Hour grid columns 16 px with a mouse; verified by the stats shot at 1280 px in both themes
- [x] 5.3 Theme cards and accent tiles wrap; verified by the /settings/appearance/theme shot at 390 px
- [x] 5.4 Role labels capitalised from the catalog ("Editor", "Viewer" in every catalog); verified by the project:share shot and `make i18n-check`

## 6. Review fixes

- [x] 6.1 Toasts on one side stack; verified by the bulk-undo shot over a reminder
- [x] 6.2 Tab panels and scroll regions draw an inset ring, none after a tap; an overlay a tap opened rests on itself; verified by `npx vitest run src/ui/overlay/sheetFocus.test.tsx` and the tab-panel and tapped-sheet shots
- [x] 6.3 Habit name clamps to two lines, the panel's row drops its hover actions, the Share placeholder is "Email"; verified by the today, inbox:task-detail and project:share shots

## 7. Check

- [x] 7.1 Docs (notifications, process-the-inbox, interface guide, design system), changelog fragment; `make docs && make docs-check`
- [ ] 7.2 `make check`
