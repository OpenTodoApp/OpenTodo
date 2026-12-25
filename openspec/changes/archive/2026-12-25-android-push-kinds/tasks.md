## 1. Web app

- [x] 1.1 `shellPush.ts` keeps the kinds in meta and posts them with the subscription; changing one re-posts it (`shellPush.test.ts`)
- [x] 1.2 Settings rows for the kinds while push delivery is on (`shellNotifications.test.tsx`)

## 2. Android

- [x] 2.1 `UnifiedPush.message` parses the activity kinds and `changes`; `ActivityPush` builds title, body, subject and path (`UnifiedPushTest`, `ActivityPushTest`)
- [x] 2.2 `Push.message` shows them on the "Activity from others" channel, a tap opens the path
- [x] 2.3 Strings in every `values-*` (`make i18n-check`)

## 3. Wrap-up

- [x] 3.1 Docs `docs/assignment-notifications.md` "On your phone"; changelog fragment `changelog.d/Fixed/android-push-kinds.md`
- [x] 3.2 Web tests, Android unit tests in CI (Gradle cannot fetch dependencies in this container), `make check` parts that run here
