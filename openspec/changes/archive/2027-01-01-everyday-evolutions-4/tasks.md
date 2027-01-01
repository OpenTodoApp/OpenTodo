## 1. Habits

- [x] 1.1 "Not today" on a due habit with a target moves it to its next day with no record, with undo. Verify: `npx vitest run src/lib/habitNotToday.test.ts`.

## 2. Time

- [x] 2.1 A task's time with its subtasks' in the row and the details. Verify: `npx vitest run src/lib/subtreeTotals.test.ts`.
- [x] 2.2 Statistics groups time entries by entry, task or top-level task, remembered on the device. Verify: `npx vitest run src/lib/entryGroups.test.ts src/app/review/statsEntries.test.tsx`.

## 3. Repeats

- [x] 3.1 Ordinal weekdays after a month or year count in quick add and the Repeat field, web and server. Verify: `npx vitest run src/lib/nlp` and `go test ./internal/quickadd`.

## 4. Loop import

- [x] 4.1 The `loop-habits` profile reads Habits.csv and each Checkmarks.csv from the ZIP, bounded, with warnings for what is not kept. Verify: `go test ./internal/importer -run Loop`.
- [x] 4.2 The format in the import screen, `ot import` and docs/import.md. Verify: `go test ./internal/cli -run Import` and `make i18n-check`.
