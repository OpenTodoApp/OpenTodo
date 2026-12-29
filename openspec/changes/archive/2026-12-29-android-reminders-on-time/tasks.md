# Tasks

Web tasks run `npm test` and `npm run build` in `web/`. Android tasks run the unit tests through CI (`ci.yml` dispatch with the Android job).

## 1. Contract and Android

- [x] 1.1 `battery-settings` in the capability enum of `mobile/contract/schema/shell.json`, `make bridge-contract`. Verify: `make repo-check` (generated files match, the additive rule).
- [x] 1.2 `Bridge.kt` lists `battery-settings` with a screen; `batteryRestricted` answers from `PowerManager.isIgnoringBatteryOptimizations`, `openBatterySettings` opens the app's details page from the visible app. Verify: `BridgeTest` (the capability only with a screen).
- [x] 1.3 `ReminderCheck`: the wake-up ten minutes before the earliest reminder more than eleven minutes away, re-armed by `Scheduler.replace`/`rearm`, cancelled by `clear`; its receiver and `AlarmReceiver` start `HiddenRun.enqueueRefresh`. Verify: `ReminderScheduleTest` (`checkAt`: none, too close, the earliest one).

## 2. Web app

- [x] 2.1 `batteryRestricted()` and `openBatterySettings()` in `web/src/lib/shell.ts`, only with the capability. Verify: `shellBridge.fixture.test.ts` (method listed with its capability).
- [x] 2.2 The notice with **Allow** in `ShellNotificationsView` while restricted, notifications on and UnifiedPush off; read again on visibility. Verify: `shellNotifications.test.tsx` (shown, hidden with push on, hidden without the capability), `make i18n-check`.

## 3. Docs and checks

- [x] 3.1 `docs/push-notifications.md` and `docs/android-app.md`: the notice, the refresh around reminders. Verify: `make docs-check`.
- [x] 3.2 `changelog.d/Changed/android-reminders-on-time.md`. Verify: `make repo-check`.
- [ ] 3.3 Device run: with battery optimisation on, move a reminder on a computer; the phone follows before it rings. Left open: it needs a phone. Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
