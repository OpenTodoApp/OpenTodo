## 1. Fixes

- [x] 1.1 Amount habit left short: today's amount records today and the habit moves past today (`habitTargets.test.tsx` "a day left short moves on", `habitActions.test.ts` "one day behind")
- [x] 1.2 A habit's current occurrence dragged in the calendar moves alone (`moveHabitOccurrence`; checked with `moveOccurrenceFromView` and in the preview)
- [x] 1.3 Comments follow a cross-scope move (`ops.test.ts` "takes the mover's comments to the copy"; checked against the server in the preview)
- [x] 1.4 No shared mark or members line for a project left with its one member (`sidebar.test.tsx`)
- [x] 1.5 `npm test` for the touched suites, `npm run build`, changelog
