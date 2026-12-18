## 1. Preference

- [x] 1.1 `user_prefs.reminder_sound` in `internal/sync/ops.go`, op schema regenerated; verified by `go test ./internal/sync -run TestGeneratedOpSchema` and `go test ./internal/httpapi -run TestV1Surface`
- [x] 1.2 Settings → Notifications → Reminders → Sound writes the preference through ops, shows a value from another device, and is found by search; verified by `npx vitest run src/app/reminderSound.test.tsx`

## 2. Delivery

- [x] 2.1 The service worker and the hidden-tab notification are silent while it is off, except an urgent reminder; verified by `npx vitest run src/lib/pushWorker.test.ts`
- [x] 2.2 `silent: true` on each non-urgent reminder handed to a native app while it is off (bridge contract); verified by `npx vitest run src/app/reminderSound.test.tsx` and `make bridge-contract`
- [x] 2.3 Android: the Quiet reminders channel; verified by `ReminderScheduleTest.silentIsReadStrictlyAndStored` and `ReminderTest.aSilentReminderUsesTheQuietChannel` in the CI workflow's Android jobs
- [x] 2.4 iPhone: no sound on a silent reminder; verified by `ShellDataTests.testParseReadsSilent` in the CI workflow's iOS job

## 3. Check

- [x] 3.1 `make check` (CI)
