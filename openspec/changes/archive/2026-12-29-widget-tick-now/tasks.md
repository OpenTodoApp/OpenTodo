## 1. iOS

- [x] 1.1 Move `CompleteTaskIntent` to `Shared/WidgetIntents.swift`, adopt `LiveActivityIntent`, add the file to the app and widget targets (`project.yml`, Xcode project)
- [x] 1.2 `WidgetCompletions.applyNow`: take the queue, run it in a hidden run under a background task, awaited; set as the intent's action in `AppDelegate`
- [x] 1.3 Unit test: the intent's action is set in the app and the tick is queued
- [ ] 1.4 On a real iPhone: tick on the widget with the app closed, the task shows completed on another device within a minute Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 2. Docs and checks

- [x] 2.1 `docs/ios-app.md` widgets section, changelog fragment
- [x] 2.2 iOS build and tests green on CI
