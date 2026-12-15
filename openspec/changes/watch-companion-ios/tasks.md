iOS and watchOS tasks run `make ios` on the CI's macOS runner. Simulator rows need a rented Mac (watch simulator paired with an iPhone simulator), recorded as such.

## 1. The link (iPhone)

- [x] 1.1 `WatchLink`: the `today` view's rows as application context (D1), empty with counts while locked; intents from the watch on the channel; ids handled once (D2). Verified by `WatchLinkTests` with a fake session over `today-seeded.json` and `today-locked.json`.
- [x] 1.2 A closed app answers a watch intent in a hidden run, as `AddTaskIntent`. Verified by a test with a fake runner.

## 2. The watch app

- [x] 2.1 `OpenTodoWatch` target in `project.yml`: Today's rows, complete with haptics and the optimistic overlay, add by text input (D3). Verified by XCTests of the watch's model and the target building in `make ios`.
- [x] 2.2 The complication (D4). Verified by its preview building and a model test (counts only while locked).
- [ ] 2.3 Done on mirrored reminder notifications. Verified by the notification category test.

## 3. Check and document

- [ ] 3.1 Simulator rows in `mobile/AUDIT.md` on a rented Mac: Today, complete, add by dictation, the phone app closed, a locked account, the complication. Verified by each row's result and where it ran.
- [ ] 3.2 `docs/ios-app.md` (Apple Watch) and `changelog.d/Added/watch-companion-ios.md`; the watch app in TestFlight. Verified by `make docs-check` and the TestFlight build.
