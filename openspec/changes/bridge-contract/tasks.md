# Tasks

Web tasks run `npm test` and `npm run build` in `web/`. Android tasks run `make android`. iOS tasks run the CI `ios` job (the project has no local Mac; a rented Mac day is not needed for this change). The server does not change, but `go test ./...` runs in `make check` before the last task.

## 1. The contract and the generator

- [x] 1.1 `mobile/contract/README.md`: what the contract is, the supported JSON Schema subset (design D1), the additive rule and how to regenerate. Verified by `make docs-check`.
- [x] 1.2 `scripts/bridge-contract.mjs` and `scripts/bridge-contract.test.mjs`: read the schema, emit TypeScript, Kotlin and Swift for a sample schema covering every construct (objects, enums, arrays with limits, `oneOf` by `kind`, `$ref`, `x-since`, descriptions), and `--check` mode. Verified by `node --test scripts/bridge-contract.test.mjs`, including golden files for the three languages.
- [x] 1.3 The additive rule: `--check` compares with the last released contract (`mobile/contract/released.json`, updated by `make release-prepare`) and fails on a renamed, retyped, removed or newly required field. Verified by test cases in 1.2's test.
- [x] 1.4 `Makefile`: `bridge-contract` regenerates; `make check` runs `--check` through `repo-check`. Verified by `make repo-check` failing on an edited generated file and passing after `make bridge-contract`.

## 2. Version 1 on the contract (no behaviour change)

- [x] 2.1 Schema for every version 1 payload: reminders, widget data (Today, Upcoming, Inbox, projects, completed, details, actions), geofences, system bars, focus, haptic kinds, file save, push, capture queue and the addresses. Verified by the generated `web/src/generated/bridge.ts` compiling under `npm run build`.
- [x] 2.2 Fixtures move to `mobile/contract/fixtures/`. The web fixture test writes there and validates each fixture against its definition. Android `sourceSets` and the iOS test bundle read from there. Verified by `git diff --stat` showing the fixtures moved byte-identical, `npm test`, `make android` and the CI `ios` job.
- [x] 2.3 `web/src/lib/shell*.ts` import the generated types. The hand-written interfaces are removed. Verified by `npm test` and `npm run build`, and `make bundle-budget` unchanged.
- [x] 2.4 Android: the parsers in `Bridge.kt`, `Reminders.kt`, `WidgetModel.kt`, `Geofences`, `Focus` and `FileSave` use the generated classes. Verified by `make android` (JVM tests over the shared fixtures, unchanged expectations). `WidgetModel.kt` keeps its section-by-section reader (design, "The widget readers stay hand-written").
- [x] 2.5 iOS: `Bridge.swift`, `Reminders.swift`, `WidgetPublication.swift` and the focus and capture code use the generated structs in `Shared/Contract`, added to the three targets in `project.yml`, regenerated with `xcodegen` in CI. Verified by the CI `ios` job (unit tests over the shared fixtures, unchanged expectations). Done for `Bridge.swift`, `Reminders.swift` and `FocusActivity.swift`; `WidgetPublication.swift` keeps its section-by-section reader (design, "The widget readers stay hand-written"). The generated files are in the committed Xcode project, checked by `bridge-contract --check`.
- [x] 2.6 Version 1 on the contract merged in three pull requests (#2592 the contract, #2594 Android, #2595 iOS). The widgets keep their own readers (design, "The widget readers stay hand-written"), so nothing a widget draws changed and no screenshots were taken. Verified by the phone jobs, which pull requests skip, run by hand on main and on each branch: Android and iOS build and test green, including `ContractFixtureTest` and `ContractFixtureTests` (CI runs 47538934382, 47539349719 and 47542720812).

## 3. The version 2 channel

- [x] 3.1 Schema for the envelope, the error codes, the lifecycle events and the `counts` view (design D4, D7, D8). `mobile/contract/VERSION` set to 1. Verified by `make bridge-contract` and the fixture test producing `channel-*.json` and `counts-*.json` (signed in, locked, empty).
- [x] 3.2 Web: `web/src/lib/shellChannel.ts` (lazy), opened only when `capabilities` has `surfaces` and `schema` is set. It handles envelope validation, the view provider and intent handler registries, coalesced pushes, the `since` filter, idempotent intents (200 ids, 10 minutes) and the size and subscription limits. Verified by `shellChannel.test.ts`: no channel without `surfaces`, invalid requests answered `invalid`, 300 writes giving at most one push per frame, a repeated intent applied once, the 17th subscription refused, a field newer than the shell's schema left out.
- [x] 3.3 Web: the `counts` provider and the events `ready`, `locked`, `unlocked`, `signed-out`, `navigated` and `server-upgraded`. Verified by vitest with fake-indexeddb: counts follow added, completed and synced tasks, and carry no title while locked.
- [x] 3.4 Android: `Channel.kt` on the existing listener (`opentodoShellChannel`), the reply proxy kept for pushes, origin checks, validation with the generated classes, `visible`, `hidden` and `memory-low`. `surfaces` and `schema` listed only in debug builds for now. Verified by JVM tests (envelope round trip, invalid dropped, limits) and an instrumented test on the CI emulator: subscribe to `counts`, add a task through the page, receive the push. The push latency with the web view covered by a native view is recorded in this design.
- [x] 3.5 iOS: `Channel.swift` with `WKScriptMessageHandler` `opentodoChannel` and `callAsyncJavaScript` in the page world, the same checks, debug builds only. Verified by XCTest for the envelope and an XCUITest in CI that subscribes to `counts` against the test server and sees a push. The timing for a 200-row payload is recorded in this design.
- [x] 3.6 Diagnostics: Settings → About → Diagnostics shows the channel state (off, open, contract version) and the counts of dropped messages by reason, on the device only. Verified by a happy-dom test of the section and `make i18n-check`.

## 4. Release and docs

- [x] 4.1 `surfaces` and `schema` listed in release builds of both apps. Verified by the shared fixture of the bridge object and the apps' unit tests.
- [x] 4.2 `mobile/README.md` (the channel, the contract, how to add a view or an intent) and `docs/build-a-client.md` (a note that the bridge is internal and not an API). Verified by `make docs-check`.
- [ ] 4.3 Changelog fragment `changelog.d/Changed/bridge-contract.md`. Device check rows in `mobile/AUDIT.md`: reminders, widgets, share and focus unchanged on the owner's iPhone and an Android phone. Verified by the rows run and recorded with their hardware.
- [ ] 4.4 `npm test`, `npm run build`, `make android`, the CI `ios` job, `make openspec-validate`, `make repo-check` and `make check` pass. Verified by their exit codes.
