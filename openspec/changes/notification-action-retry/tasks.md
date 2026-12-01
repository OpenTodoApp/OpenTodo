# Tasks

Web tasks run `npm test` and `npm run build` in `web/`; Android tasks run `./gradlew :app:testDebugUnitTest` in `mobile/android/`.

## 1. Web app

- [x] 1.1 `handleShellUrl` counts a notification, widget or quick-add action as applied only when it was, and as failed when it throws or Done finds nothing to complete; `applyReminderAction` returns whether it applied. Verified by `shellActions.test.ts` ("Done from the shell writes the completion as ops", "a Done that did not apply is not counted as applied", "Done on a task completed or deleted elsewhere").
- [x] 1.2 The background run ends at once when its action failed and hands `{"added":[],"failed":true}` to `backgroundDone`, also when the action did not finish by the limit. Verified by `shellBackground.test.ts` ("a notification action that failed ends the run at once", "waits for the action ... and says it did not apply").
- [x] 1.3 The shared fixture `quick-add-notification.json` carries the `failed` answer. Verified by `shellBridge.fixture.test.ts`.

## 2. Android app

- [x] 2.1 `HiddenRunWorker` returns `Result.retry()` for a notification action's run that was not heard or says `failed`, five runs at most; other runs end as before. Verified by `HiddenRunTest` ("readsWhetherTheRunsActionFailed" from the shared fixture, "aNotificationActionThatWasNotStoredRunsAgainAFewTimes").
- [ ] 2.2 Device run on Android: with the server unreachable and no cached app, tap Done on a repeating task's notification; once the server answers again, a repeated run completes the occurrence and the web shows the series on its next date. Left open: it needs a phone.
