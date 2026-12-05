## 1. Calculators

- [x] 1.1 `internal/recurrence/latest.go` `Rule.Latest` and `web/src/lib/recurrence.ts` `latestOccurrence`; "latest" vectors in `recurrence.vectors.json`, run by `TestLatestVectors` and `recurrence.test.ts`

## 2. Devices

- [x] 2.1 `web/src/lib/repeatReminder.ts` (`repeatFireAt`, `withRepeat`) used by `reminderWatcher.dueReminders`; `repeatReminder.test.ts`; `npm test`

## 3. Server

- [x] 3.1 `internal/push/repeat.go`: `repeatQuery`, `RepeatFireAt`, `dueRepeats`, `nextRepeatAt`; `dueReminders` and `NextDue` use them; the account rules shared as `deliverable`; `TestRepeatFireAt`, `TestSchedulerRepeatsMissedOccurrences`; `go test ./internal/push/...`

## 4. Docs

- [x] 4.1 `docs/task-reminders.md` ("When a reminder goes off"); changelog fragment
