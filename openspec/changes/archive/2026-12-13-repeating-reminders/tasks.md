## 1. Data

- [x] 1.1 `reminder.repeat_minutes` in `internal/sync/ops.go` with kind `repeat_minutes` (`kinds.go`, `kindnames.go`); `TestCheckKindTable`, `TestGeneratedOpSchema` (regenerated `web/src/generated/opSchema.ts`); `go test ./internal/sync`

## 2. Server

- [x] 2.1 `internal/push/interval.go` `IntervalFireAt`, `nextIntervalAt`; `repeatQuery` and `repeatCandidate.firing`/`.next` in `repeat.go`; `TestIntervalFireAt`, `TestSchedulerRepeatsEveryInterval`; `go test ./internal/push/...`

## 3. Devices

- [x] 3.1 `web/src/lib/repeatReminder.ts` `intervalFireAt`, `nextIntervalFireAt`, `withRepeat`, `nextFireAt`, used by `reminderWatcher` and `shellPublish`; `repeatReminder.interval.test.ts`; `npm test`
- [x] 3.2 `reminders.ts` writes and validates `repeat_minutes`; the Repeat select in `RemindersField.tsx` and the chip's mark; `reminders.test.ts`, `remindersField.test.tsx`; `npm run build`

## 4. Docs

- [x] 4.1 `docs/task-reminders.md`, `docs/sync.md`; changelog fragment; `make docs`
