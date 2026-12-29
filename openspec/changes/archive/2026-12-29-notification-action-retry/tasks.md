# Tasks

Web tasks run `npm test` and `npm run build` in `web/`; Android tasks run `./gradlew :app:testDebugUnitTest` in `mobile/android/`.

## 1. Web app

- [x] 1.1 `handleShellUrl` counts a notification, widget or quick-add action as applied only when it was, and as failed when it throws or Done finds nothing to complete; `applyReminderAction` returns whether it applied. Verified by `shellActions.test.ts` ("Done from the shell writes the completion as ops", "a Done that did not apply is not counted as applied", "Done on a task completed or deleted elsewhere").
- [x] 1.2 The background run ends at once when its action failed and hands `{"added":[],"failed":true}` to `backgroundDone`, computed when it reports, also when the action is still waiting; a Done still waiting then writes nothing. Verified by `shellBackground.test.ts` ("a notification action that failed ends the run at once", "waits for the action ... and says it did not apply", "a Done still waiting when the run says it failed does not write afterwards").
- [x] 1.3 Done reads `at`, the firing shown, and leaves a series alone when an occurrence was completed at or after it. Verified by `shellActions.test.ts` ("Done run twice for one firing of an absolute reminder of a daily series advances it once", "an occurrence completed elsewhere after the firing is not completed again").
- [x] 1.4 The shared fixtures carry the `failed` answer (`quick-add-notification.json`) and a Done with `at` (`actions.json`). Verified by `shellBridge.fixture.test.ts`.

## 2. Android app

- [x] 2.1 `HiddenRunWorker` returns `Result.retry()` for a notification action's run that says `failed` or whose page did not load, five runs at most with a one-minute exponential backoff; a page that loaded and said nothing, and other runs, end as before. Verified by `HiddenRunTest` ("readsWhetherTheRunsActionFailed" from the shared fixture, "aNotificationActionThatWasNotStoredRunsAgainAFewTimes", "aPageThatLoadedAndSaidNothingIsNotRunAgain").
- [x] 2.2 The action's address names the firing (`&at=`), a location reminder's the crossing. Verified by `HiddenRunTest` ("theActionNamesTheFiringItAnswers") and `BridgeFixtureTest` ("addressesTheWebAppReads").
- [ ] 2.3 Device run on Android: with the server unreachable and no cached app, tap Done on a repeating task's notification; once the server answers again, a repeated run completes the occurrence and the web shows the series on its next date. Left open: it needs a phone. Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
