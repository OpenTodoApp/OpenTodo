## 1. Contract and web app

- [x] 1.1 `ShellReminderWithdrawal(s)` and the `withdraw-reminders` capability in `mobile/contract/schema`, `make bridge-contract`
- [x] 1.2 `shellWithdrawals` and `withdrawReminders`, called from `publishReminders` (`shellPublish.test.ts`, `shell.test.ts`), the `reminders-withdraw.json` fixture (`shellBridge.fixture.test.ts`)

## 2. iPhone app

- [x] 2.1 `withdrawReminders` on the bridge, the capability in both runs, `Reminders.withdraw` and `Reminders.withdrawn` (`ShellDataTests`, read from the fixture; CI builds and tests the app)
- [x] 2.2 A ringing urgent alarm for a withdrawn reminder stops (`AlarmTests`)

## 3. Docs

- [x] 3.1 `mobile/README.md` bridge table, `docs/ios-app.md` or `docs/task-reminders.md`, the changelog fragment
