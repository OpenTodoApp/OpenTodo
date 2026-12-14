## 1. Server

- [x] 1.1 `notify.Completed` and `CompletedSink`; `emitStatus` emits it for every completion (`go test ./internal/notify ./internal/sync -run Status`)
- [x] 1.2 `push.Service.TaskCompleted`: withdraw to the devices of users with a recently delivered reminder, or a series reminder for an occurrence; Safari skipped (`go test ./internal/push -run 'Completion|CompletedOccurrence|Withdraw'`)

## 2. Web

- [x] 2.1 The service worker's `withdraw` branch closes the task's reminder notifications (`npx vitest run src/lib/pushWorker.test.ts`)

## 3. Docs

- [x] 3.1 `docs/task-reminders.md`, the changelog fragment
