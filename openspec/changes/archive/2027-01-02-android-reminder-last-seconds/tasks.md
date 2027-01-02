# Tasks

## 1. Android

- [x] 1.1 `Scheduler.arm` rings a reminder less than five seconds ahead at its time; `AlarmReceiver.ring` is shared with the alarm. Verify: `ReminderTest` `aReminderHandedOverInItsLastSecondsRingsOnTime` (fails before the change) and `aReminderTakenAwayInItsLastSecondsStaysSilent`.
- [x] 1.2 The whole instrumented and unit suites still pass. Verify: `make android`, the instrumented suite on an Android 14 emulator.
- [x] 1.3 End to end on an emulator against a server: the phone's clock behind, and edits elsewhere around the reminder. Verify: every reminder shows.

## 2. Docs and checks

- [x] 2.1 `changelog.d/Fixed/android-reminder-last-seconds.md`. Verify: `make repo-check`.
- [x] 2.2 `make docs`, `make docs-check`, `openspec validate --all --strict`.
