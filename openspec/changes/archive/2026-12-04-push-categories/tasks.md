## 1. Server

- [x] 1.1 `push_subscriptions` late columns `notify_reminder` (1) and `notify_mentioned`, `notify_unblocked`, `notify_page`, `notify_routine` (0); `push.Notify` with seven categories, `NotifyInput` keeping a category left out; verified by `go test ./internal/push -run 'TestNewDeviceTakesRemindersOnly|TestUpsertWithoutNotify'` and `go test ./internal/store`
- [x] 1.2 `push.Categories` equals `channels.Events`; verified by `go test ./internal/push -run TestCategoriesAreTheChannelEvents`
- [x] 1.3 Reminders skip a device with Reminders off; every payload carries `category`; verified by `go test ./internal/push -run TestReminderSkipsDeviceWithRemindersOff` and the regenerated `bridge/push-message.json` (`TestPushMessageFixture`)
- [x] 1.4 Mention, unblocked, task page and routine notice pushes through `notifyTask`, with titles and text only under Include task titles and never encrypted; the routine engine's sink includes push; verified by `go test ./internal/push -run 'TestEveryCategoryReachesOnlyItsDevices|TestNewCategoriesFollowTitlesAndEncryption'`
- [x] 1.5 REST: `notify` takes the new categories, the v1 surface and the OpenAPI description grow; verified by `go test ./internal/httpapi -run 'TestPushSubscribeNotifyChoices|TestV1SurfaceIsAdditive|TestOpenAPIDescription'`

## 2. Web

- [x] 2.1 `PushNotify` with seven categories, filled with the defaults from an older server or stored choice; verified by `npx vitest run src/lib/push.test.ts`
- [x] 2.2 Settings → Notifications: `PushCategories`, one switch per category while push is on; verified by `npx vitest run src/app/notificationsSettings.test.tsx`
- [x] 2.3 The Android app's settings: the categories but Reminders below UnifiedPush delivery, `setShellPushNotify` posting them; verified by `npx vitest run src/app/shellPush.test.tsx`
- [x] 2.4 The service worker shows each category in its words, tagged by category and subject, in every maintained language; verified by `npx vitest run src/lib/pushWorker.test.ts`
- [x] 2.5 Strings extracted and translated; verified by `node scripts/i18n/extract.mjs --write` and `node scripts/i18n-check.mjs`

## 3. Android

- [x] 3.1 `UnifiedPush.message` reads a category's push; `PushCategories` maps categories to channels (Reminders keep `reminders`), words, tags and paths; `CategoryNotifier` creates the channels at registration and shows the push; strings in every language; verified by `PushCategoriesTest` and `UnifiedPushTest` (`make android`, needs a JDK and the Android SDK)

## 4. Docs and release

- [x] 4.1 `docs/assignment-notifications.md` becomes "Push categories", `docs/push-notifications.md` links it; verified by `cd web && npm run docs:build && npm run docs:check`
- [x] 4.2 Changelog fragment `changelog.d/Added/push-categories.md`
- [x] 4.3 `go test ./...`, `npm test` and `npm run build` in web/
