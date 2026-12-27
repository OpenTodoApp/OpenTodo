# Tasks: Avoidance habits in widgets

- [x] 1. Exclude `habit_mode: "avoid"` tasks in `widgetTasks` (`web/src/lib/shellPublish.ts`).
- [x] 2. Add coverage in `web/src/lib/shellPublish.test.ts` (widget task set and Today widget list) and run `cd web && npx vitest run src/lib/shellPublish.test.ts`.
- [x] 3. Run `make openspec-validate`, `make docs-check`, and the habit + shell test suites; rebuild the Docker test image and verify on the Android Today widget.
