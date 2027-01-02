# Tasks

## 1. One answer about titles

- [x] 1.1 `web/src/lib/shellTitles.ts`: both switches, moved from `lib/shellPublish.ts` (D1, D3): `push:includeContent`, on until turned off, and `shell:encryptedTitles`, off until turned on; `shellTitlesEnabled()` answers with the one that belongs to the account, picked by the stored encryption flag. Verified by vitest `src/lib/shellTitles.test.ts`: each default, an earlier "on" does not count after encryption is turned on, neither switch changes the other, sign-out forgets both
- [x] 1.2 Reminders, location reminders and the Focus session use that answer; the `encrypted` option of `shellReminders` and `shellGeofences` goes; the push subscription and the `counts` view keep to "Include task titles" (D3). Verified by vitest `src/app/shellNotifications.test.tsx`, `src/lib/geofences.test.ts` and `src/lib/focus/shellPublish.test.ts`: on an encrypted account no title and no due until the switch is on, then the same hand-over as without encryption, and nothing while locked, also at a start before the encryption state is loaded; by `src/app/shellPush.test.tsx`: the switch makes no request; and by `src/lib/shellBridge.fixture.test.ts` with every fixture's payload unchanged
- [x] 1.3 The descriptions of `title` in `mobile/contract/schema/focus.json` and `geofences.json`, `mobile/README.md`, and the encrypted fixtures' descriptions say the new rule. Verified by `make bridge-contract` leaving only comment changes in the generated types
- [x] 1.4 The unarchived deltas that repeat the old rule follow it: `push-due-date`, `ios-shell` and `location-reminders`; so do the Focus requirements in `focus-mode` and `native-shells`. Verified by `make openspec-validate`, and no spec or unarchived delta saying "the account is not encrypted" about titles
- [x] 1.5 `docs/e2ee.md` and `docs/reminders.md` say what the phone's notifications show on an encrypted account and that the server never gets the title. Verified by `make docs-check`

## 2. The switch

- [x] 2.1 "Show decrypted task titles" in `app/ShellNotifications.tsx`, only on an encrypted account and in the place of "Include task titles" (D2), following encryption turned on or off while the page is open; "Never with encryption" goes from the other row; the texts translated in every catalog. Verified by vitest `src/app/shellNotifications.test.tsx` (the row is there only on an encrypted account, reads Off, turning it on hands over the titles, On after a reload) and `make i18n-check`
- [x] 2.2 The settings search lists the row only in an app on an encrypted account. Verified by vitest `src/app/settingsIndex.test.ts`
- [x] 2.3 Stories of the row, off and on, in `app/nativeShell.stories.tsx`. Verified by `make ui-lint` and by looking at them at 390 and 1280 px in light and dark
- [x] 2.4 `docs/push-notifications.md`, `docs/android-app.md` and `docs/ios-app.md` say where to turn it on and that the names then show on the lock screen; the decision in `docs/design-decisions.md`; the changelog fragment `changelog.d/Added/encrypted-reminder-titles.md`. Verified by `make docs-check` and `make repo-check`

## 3. Reminders by push on Android

- [x] 3.1 A pushed reminder without a title takes it from the phone's schedule (D4): a pure function in `UnifiedPush.kt`, used by `PushReceiver.kt`, and the sentence about it in `docs/android-app.md` "On time through UnifiedPush". Verified by `UnifiedPushTest` (the push's own title wins, else the schedule's, else none) and `PushTest` in `make android` or CI's Android jobs

## 4. From the review

- [x] 4.1 Locking the account removes the reminder notifications already shown, on Android and iOS (D6). Verified by `ReminderTest` on an emulator; `ShellDataTests` on iOS needs CI's macOS job
- [x] 4.2 Ciphertext counts as no title for reminders, location reminders and the Focus session (D6). Verified by vitest `src/lib/shellPublish.test.ts`, `src/lib/geofences.test.ts`, `src/lib/focus/shellPublish.test.ts` and `src/lib/reminderBody.test.ts`
- [x] 4.3 A push takes a title and a due only from the schedule's reminder of the same task (D6). Verified by `UnifiedPushTest`
- [x] 4.4 The regular and location reminders have a public version on Android (D6). Verified by `ReminderTest`
- [x] 4.5 Locking also takes the Focus session's end away on Android, and one still owed then has no title (D6). Verified by `FocusTest` on an emulator
- [x] 4.6 The relay registration tells the server "Include task titles", never the encrypted account's switch, and follows the stored lock (D7). Verified by vitest `src/lib/applePush.test.ts`
- [x] 4.7 A reminder pushed through the relay keeps the title of the phone's own notification (D7). `ApplePushTests` needs CI's macOS job

## 5. Check

- [x] 5.1 End to end in Chromium against a built server, with a stand-in for the Android app's bridge: on an encrypted account the hand-over has no titles, has them after the switch is turned on, loses them when it is turned off, is empty while locked and at a start while locked, and no request body contains the title in plain text; without encryption the switch is not there
- [x] 5.2 `make check`
- [x] 5.3 `make android` (JDK 17 or later and the Android SDK), or CI's Android jobs
