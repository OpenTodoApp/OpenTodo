# Tasks

## 1. Rule

- [x] 1.1 `web/src/lib/reminderSource.ts` and `internal/zoned/source.go`, pinned by `reminderSource.vectors.json` (`reminderSource.test.ts`, `TestReminderSourceVectors`)

## 2. Web

- [x] 2.1 `reminderFollowUps` follows parent dates and moves (`reminders.test.ts` "subtask reminders follow the parent")
- [x] 2.2 `followSharedDueChanges` walks the subtree (`reminders.test.ts`)
- [x] 2.3 `fillInheritedReminders` after a pull, a past time written dismissed (`reminders.test.ts`)
- [x] 2.4 Watcher and native schedule wait under a task in the Trash (`reminderWatcher.test.ts`)
- [x] 2.5 Panel line (`remindersField.test.tsx`), translations (`make i18n-check`)

## 3. Server

- [x] 3.1 `reminderOpsForTaskAs` and reminder creation from the source (`TestRestSubtaskReminderFollowsParent`)
- [x] 3.2 Agent tools reminder creation from the source (`go test ./internal/agenttools`)
- [x] 3.3 Push waits under a task in the Trash (`TestReminderUnderTrashedTaskWaits`)

## 4. Docs and checks

- [x] 4.1 Reminders guide, changelog fragment
- [x] 4.2 Security review of the diff; `make check` parts touched
