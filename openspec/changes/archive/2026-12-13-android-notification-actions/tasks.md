# Tasks

- [x] Support optional `until` snooze timestamp in `web/src/lib/shellActions.ts` with unit test
- [x] Add `NotificationActions.kt` (action model, snooze calculation, Settings card injection) and `Prefs.notificationActions`
- [x] Add `NotificationActionsActivity.kt` (Compose Native Kit sheet with up to three ordered buttons)
- [x] Wire configurable actions into `Reminders.kt`, `Bridge.kt`, `MainActivity.kt`, and `AndroidManifest.xml`
- [x] Add 10-locale Android strings and `NotificationActionsTest.kt`; verify web tests, `make openspec-validate`, and `make android`
- [x] Verify per-slot selection, date and time validation and absolute targets with NotificationActionsTest.
- [x] Verify cancellation, replacement and delivery using an Android emulator and run make check.
- [x] Add local picker suggestions and verify selection, duplicate dates and confirmation.
- [x] Replace inline spinners with the Native Kit sheet and verify the draft and cancellation.
