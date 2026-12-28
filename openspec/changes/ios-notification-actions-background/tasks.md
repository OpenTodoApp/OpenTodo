## 1. iOS

- [x] 1.1 Reminder actions without `.foreground`, with `.authenticationRequired`; `at` in the notification's `userInfo` (`Reminders`)
- [x] 1.2 `backgroundDone`'s result through the bridge to `HiddenRun` (`heard`, `failed`); unit test on `BridgeHost`
- [x] 1.3 `NotificationActions` queue: add, take, settle, hand to the app after five runs; unit tests
- [x] 1.4 The response: active app → visible app; otherwise queue and hidden run under a background task; queue also on activation and with the background refresh
- [x] 1.5 The reminder address carries `at`; the fixture test covers every case
- [ ] 1.6 On a real iPhone: Done, Snooze and Dismiss from the Lock Screen with the app closed, nothing opens and the laptop shows the change; airplane mode then opening the app applies it

## 2. Docs and checks

- [x] 2.1 `docs/ios-app.md`, `mobile/README.md`, changelog fragment
- [ ] 2.2 iOS build and tests green on CI
