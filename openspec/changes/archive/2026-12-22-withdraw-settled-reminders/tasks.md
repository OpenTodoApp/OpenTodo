## 1. Server

- [x] 1.1 A dismissed or snoozed reminder that was pushed emits `ReminderSettled`; the push service sends a withdrawal to its owner's reminder subscriptions. Verify: `go test ./internal/push -run TestSnoozedOrDismissedReminderIsWithdrawn`.

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Added/withdraw-settled-reminders.md`, reminders guide. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `go test ./...`.
