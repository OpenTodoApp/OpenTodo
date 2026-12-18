# Tasks: Habit series in the weekly review

- [x] 1. Exclude `habit: true` series from `reviewSteps` inbox/overdue/ahead/someday lists in `web/src/lib/review.ts`.
- [x] 2. Add coverage in `web/src/lib/review.test.ts` (overdue builds + avoidance excluded, plain overdue kept) and run the review suites.
- [x] 3. Run `make openspec-validate`, `make docs-check`, and `make check`; rebuild, redeploy, verify on Android, and push to PR #3008.
