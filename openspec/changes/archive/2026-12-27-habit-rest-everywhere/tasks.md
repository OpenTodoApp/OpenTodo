## 1. Fix

- [x] 1.1 `restingHabitIds` in `web/src/lib/habits.ts`; `stripHabits` takes the person's week start (TodayStrip, TodayHabitsRow, useTodayView). Verified by `habitTargets.test.tsx` "A week that starts on Sunday".
- [x] 1.2 The widget publication leaves resting habits out of the Today list and the Upcoming lead (`shellPublish.ts`). Verified by `restingHabitIds` in `habitTargets.test.tsx` and `npm test`.
- [x] 1.3 Display mode: resting habits out, habits under Today without a date, never late (`DisplayScreen.tsx`). Verified by `displayScreen.test.tsx` "a habit is never in Earlier nor dated".
- [x] 1.4 Changelog fragment and docs; `npm run check`, `npm test`, `npm run build` in web/.
