## 0. Decision

- [ ] 0.1 The maintainer chooses an option (design: A, B or C) and answers the open questions (viewers, the word "Everyone", the author on an assigned task, REST/CLI/MCP). This change assumes B and lands after `push-categories` (#2550), whose `reminder` category it reuses (review of this pull request)

## 1. Op schema and sync

- [ ] 1.1 `reminder.shared` (`kBool`, default `false`) and the personal entity `reminder_state` (`reminder_id`, `snoozed_until`, `delivered_at`, `dismissed_at`, `deleted_at`) in `internal/sync/ops.go`; `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, contract fixture regenerated
- [ ] 1.2 Scope resolution: a reminder created with `shared: true` lives in its task's scope (unique id), anything else stays personal; `reminder_state` is always personal; flipping `shared` is `scope_change`; editors and up write shared reminders, viewers get `forbidden` (`go test ./internal/sync -run 'TestSharedReminderScope|TestSharedReminderFlip|TestSharedReminderViewer|TestSharedReminderIDOwnership'`)
- [ ] 1.3 `reminder_check.go`: shared reminders only on tasks of a shared project, no `arrive`/`leave`, no `urgent`, at most 10 live per task, never `delivered_at`/`dismissed_at`; writes from a sync client without the feature `shared_reminders` refused with the server value (`go test ./internal/sync -run 'TestSharedReminderShape|TestSharedReminderLimit|TestSharedReminderOlderClient'`)
- [ ] 1.4 Server paths that change a due date or deadline (REST, CalDAV, MCP, rules, completion of a series) recompute the task's shared relative and deadline reminders in the same batch (`go test ./internal/sync ./internal/httpapi ./internal/caldav -run SharedReminderFollowsDue`)
- [ ] 1.5 Convergence: concurrent shared reminder edits, and a member's `reminder_state` written on two devices offline (`go test ./internal/sync -run 'TestConvergence.*SharedReminder'`)

## 2. Delivery on the server

- [ ] 2.1 Recipients: the assignee, else owner, admins and editors; the same rule in Go and in the web app, pinned by shared vectors (`go test ./internal/push -run TestSharedReminderRecipients`, vitest `src/lib/sharedReminders.test.ts`)
- [ ] 2.2 The scheduler's pass over shared reminders: each recipient's `reminder` category, away period, titles and encryption rule; `delivered_at` recorded in the recipient's `reminder_state`; once per recipient and firing; none for a completed, deleted, trashed or archived task; each recipient's send budget (`go test ./internal/push -run 'TestSharedReminderPush|TestSharedReminderSnoozed|TestSharedReminderEncryptedRecipient|TestSharedReminderAway'`)
- [ ] 2.3 Channels with `reminder` and the iPhone relay's wake-ups for each recipient (`go test ./internal/channels ./internal/push -run SharedReminder`)

## 3. Web

- [ ] 3.1 `web/src/lib/reminders.ts`: add a shared reminder, switch Just me/Everyone by delete-and-create in one batch (one Undo), recompute shared reminders with a due change, repair a stale one after a pull, snooze and dismiss through `reminder_state`; declare the sync feature `shared_reminders` (vitest `src/lib/reminders.test.ts`, `src/lib/sharedReminders.test.ts`)
- [ ] 3.2 In-app card, service worker and the shells' coming reminders include shared reminders only for a recipient, with the `reminder_state` id (vitest `src/app/reminderCardCompact.test.tsx`, `src/lib/pushWorker.test.ts`, `src/lib/shell*.test.ts`)
- [ ] 3.3 `RemindersField`: the Just me / Everyone choice on a shared task for editors and up, keyboard-reachable; the row's recipient (`· Everyone`, `· Ana`, `· You`); read-only rows for viewers; strings in every shipped language (vitest `src/app/remindersField.test.tsx`, `node scripts/i18n-check.mjs`)
- [ ] 3.4 Screens: the reminder menu and a shared row at 1280 and 390 px, light and dark (`make preview`, `make shots`, attached to the pull request)
- [ ] 3.5 `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `make bundle-budget` in web/

## 4. Docs

- [ ] 4.1 `docs/task-reminders.md` (Everyone), `docs/sharing.md` ("Labels and reminders stay personal" becomes "Labels and your own reminders stay personal"), `docs/recurring-and-reminders.md`, `docs/roles-and-assignments.md`, `docs/reminders.md`; changelog fragment `changelog.d/Added/shared-task-reminders.md` (`make docs`, `make docs-check`)

## 5. Check

- [ ] 5.1 `go test ./...`, `make check`, `npx openspec validate --all --strict`
