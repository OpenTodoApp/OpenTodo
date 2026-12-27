# Tasks

## 1. Prototype

- [x] 1.1 Variants A/B/C/D in the design canvas; the maintainer chose "Add + Today A", number only.

## 2. Apple Watch

- [x] 2.1 Round Today: countdown within the hour, else count in the day's ring, tick at zero (D1). Verify: `testTheCountdownOnlyWithinTheHour` in `OpenTodoTests` and the OpenTodoWatch scheme builds in CI.
- [x] 2.2 Add task complication and the app opening on a new task from `opentodo://add` (D2). Verify: the OpenTodoWatch scheme builds in CI; on a device after TestFlight (`mobile/AUDIT.md`).

## 3. Docs

- [x] 3.1 `docs/ios-app.md` describes both complications; changelog fragment. Verify: `make docs-check`.
