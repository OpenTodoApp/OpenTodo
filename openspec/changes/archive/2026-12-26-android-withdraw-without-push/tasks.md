## 1. Android app

- [x] 1.1 `ReminderSchedule.withdrawn`, tested against the shared fixture `reminders-withdraw.json` (`BridgeFixtureTest`)
- [x] 1.2 `Notifier.withdraw` for the hand-over, the bridge method and the capability in both runs (`ReminderTest`, on an emulator)

- [x] 1.3 A sync every 15 minutes while a reminder shows, without UnifiedPush, and an expedited refresh (D6): `ReminderSchedule.shownCheckAt` (`ReminderScheduleTest`), `Scheduler.checkShown` (`ReminderTest`)

## 2. Web app

- [x] 2.1 `shellWithdrawals` also covers a reminder that fired after the completion (D5): `shellPublish.test.ts` and the shared fixture `reminders-withdraw.json`

## 3. Docs

- [x] 3.1 `docs/task-reminders.md`, `docs/android-app.md`, the bridge table in `mobile/README.md`, the changelog fragment
