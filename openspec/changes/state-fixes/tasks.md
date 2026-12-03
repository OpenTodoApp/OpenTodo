## 1. Loading

- [x] 1.1 Day, Week and Month show the `Skeleton` until the tasks are read, and the Day and Week scroll to the start hour once drawn; verified by a Playwright check sampling `/day`, `/week` and `/month` every 100 ms after navigation at 1280 and 390 px (no "0m / 8h", empty Unscheduled lane or "Nothing planned." before the tasks) and `npx vitest run src/app/calendarView.test.tsx src/app/monthView.test.tsx`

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

## 6. Check

- [x] 6.1 Docs (notifications, process-the-inbox, interface guide, design system), changelog fragment; `make docs && make docs-check`
- [ ] 6.2 `make check`
