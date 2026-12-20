# Tasks

## 1. Proposal

- [x] 1.1 Proposal stories `Proposals/widget-ring-dial` and shots. Verify: `make proposal-shots NAME=widget-ring-dial`.

## 2. iPhone

- [x] 2.1 Today widget in small, medium and large with the ring (D1, D2, D3). Verify: the iOS build and `OpenTodoTests` in CI (`make ios`).
- [x] 2.2 Lock Screen widgets: circular dial, rectangular next task with the line of the day, inline (D4). Verify: the iOS build in CI and a model test of the dial's points.

## 3. Apple Watch

- [x] 3.1 `WatchRow.time` from the publication (D5). Verify: a `WatchLink` context test.
- [x] 3.2 The complication as a dial: circular, rectangular, inline, corner. Verify: the OpenTodoWatch scheme builds in CI.

## 4. Android

- [x] 4.1 The Today widget's ring header and the Calma accent (D6). Verify: `./gradlew :app:testDebugUnitTest` and the Android build in CI.

## 5. Docs

- [x] 5.1 `mobile/README.md`, `docs/ios-app.md` and the Android widget docs describe the ring and the dial; changelog fragment. Verify: `make docs-check`.

Not run on a device: the Lock Screen widgets and the watch complication in the tinted modes, and the Android ring on a launcher; to record in `mobile/AUDIT.md` after the next TestFlight and an emulator run.
