## 1. Build

- [x] 1.1 `habitsPlace` in `web/src/app/habits/TodayStrip.tsx`; the strip and the phone row draw in the slot their habits belong in (top or end); verify with `npx vitest run src/app/habits.test.tsx src/phone/phoneListParts.test.tsx`
- [x] 1.2 Wide Today and phone Today render the end slot after the list, before Close the day
- [x] 1.3 Native Today: the `habits` card carries `end: true` once all are kept; verify with `npx vitest run src/app/surfaces/todayView.test.tsx`
- [x] 1.4 Changelog fragment, shots at 1280 and 390 px in light and dark; `npm test` and `npm run build` in web/
