# Tasks

## 1. Proposal

- [x] 1.1 Proposal stories `web/src/proposals/calm-calendar.stories.tsx` (Computer: Week, Computer: Month, Phone: Week, Phone: Month, Phone: Day); verify with `make proposal-shots NAME=calm-calendar` at 1280 and 390 px, light and dark
- [x] 1.2 Rows in `docs/design-decisions.md` for D2's choices; verify `make docs-check`

## 2. Computer

- [x] 2.1 The calm header: Day, Week, Month in the switch, Quarter and Plan in the page menu (A calm calendar header); verify `npx vitest run src/app/calendarView.test.tsx` and `make shots SCREENS=week,month` at 1280 px
- [ ] 2.2 The all-day row only when used, three rows and "+N more", every day a drop target during a drag (Unscheduled lane on a touch screen); verify `npx vitest run src/app/calendarLaneFold.test.tsx src/app/calendarView.test.tsx`
- [ ] 2.3 Blocks: circle, one line under an hour, events as outlines; hour lines, accent now line, weekend tint (Tasks as calendar blocks, Events drawn in Day and Week); verify `npx vitest run src/app/calendarEventsAllViews.test.tsx src/app/calendarCompleted.test.tsx` and the calendar stories' baselines
- [x] 2.4 Projections quieter in the Week, none in Month cells (Projected occurrences in the calendar); verify `npx vitest run src/app/calendarProjections.test.tsx`
- [x] 2.5 Month cells as quiet lines (Cell contents); verify `npx vitest run src/app/monthView.test.tsx` and `make shots SCREENS=month`

## 3. Phone

- [x] 3.1 The row under the bar: Previous, Day/Week/Month, Next; Today in the bar (Calendar chrome on a phone); verify `npx vitest run src/app/calendarPhoneChrome.test.tsx` and `node scripts/e2e-layout.mjs` at 360 and 390 px
- [x] 3.2 Empty days in one line in the Week (Empty days on the phone's Week); verify `npx vitest run src/phone/phoneCalendar.test.tsx`
- [x] 3.3 Dots in the Month (Month on narrow screens); verify `npx vitest run src/app/monthView.test.tsx src/app/calendarEventsAllViews.test.tsx` and `make shots SCREENS=month WIDTHS=390`
- [ ] 3.4 The Day's date-only tasks as one line of chips, with 2.2 (Unscheduled lane on a touch screen); verify `make shots SCREENS=day,week WIDTHS=390`

## 4. Close

- [ ] 4.1 `make check`, `make ui-lint`, `A11Y_ONLY=1 node scripts/ux-audit/tour.mjs` for day, week, month, before/after shots in each pull request; `openspec validate --all --strict`; changelog fragment `changelog.d/Changed/calm-calendar.md`
