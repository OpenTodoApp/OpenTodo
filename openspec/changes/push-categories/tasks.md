## 1. Server

- [x] 1.1 `push.Notify` holds the seven categories; five additive `push_subscriptions` columns (reminders on, the rest off); `NotifyPatch` sets `assigned` and `status` as posted and keeps a left-out category (`go test ./internal/push -run 'TestNewSubscriptionGetsReminders|TestNotifyPatchKeepsMissingKeys'`, `go test ./internal/httpapi -run TestPushSubscribeNotifyChoices`)
- [x] 1.2 The reminder scheduler skips a device with reminders off and still records the firing once (`go test ./internal/push -run TestRemindersOffSkipsTheDevice`)
- [x] 1.3 `mentioned`, `unblocked`, `page` and `routine` pushes to the devices that opted in; the routine engine's sink includes push; content only with titles and never for an encrypted account; a page's pushes pause for 5 minutes (`go test ./internal/push -run 'TestEachCategoryReachesItsDevices|TestRoutineNoticeContent|TestPagePushCooldown'`)
- [x] 1.4 The API description and the v1 surface gain the new keys (`go test ./internal/httpapi -run 'TestOpenAPIDescription|TestV1SurfaceIsAdditive'`)

## 2. Web

- [x] 2.1 `PushNotify` with seven categories; a stored or served choice without the new keys reads them from the defaults (vitest `src/lib/push.test.ts`)
- [x] 2.2 Settings → Notifications lists one switch per category while push is on, in the channels' order (vitest `src/app/notificationsSettings.test.tsx`)
- [x] 2.3 The service worker shows `mentioned`, `unblocked`, `page` and `routine` pushes titled with the category's catalog label, and opens the task or the run (vitest `src/lib/pushWorker.test.ts`)

## 3. Docs

- [x] 3.1 `docs/push-notifications.md` "Choose what each device gets", `docs/assignment-notifications.md`, `docs/api.md` (`make docs-check`)

## 4. Shells (follow-up changes)

- [ ] 4.1 Android: show the other categories from UnifiedPush, one notification channel per category named with its label, and the category switches in the app's settings (`make android`: `UnifiedPushTest`)
- [ ] 4.2 iOS: notification categories for the relay's pushes, once the relay carries more than reminders (ios-push-relay)

## 5. Check

- [x] 5.1 `go test ./internal/push ./internal/httpapi ./internal/store ./internal/tenant/...`, `npm run typecheck`, `npm run lint`, the vitest files above, `node scripts/i18n-check.mjs`, `npx openspec validate --all --strict`
