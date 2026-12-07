# Bridge version 2: one contract for payloads, views, intents and events

Step 1 of the umbrella change `native-surfaces` (phase 1, foundations). Read its design for the architecture (D1), how surfaces get data (D2) and change it (D3), and the rules every step follows (D11).

## Why

Native surfaces need a live conversation with the web app: ask for a view, receive new versions of it as the data changes, send an intent and learn whether it was applied. Bridge version 1 cannot carry that. It is built for one-way publications (the reminder schedule, the widget data) and for addresses the web app opens in a background run.

Bridge version 1 also defines each payload three times, by hand: a TypeScript interface (`web/src/lib/shell.ts`), a Kotlin parser over `org.json` and a Swift parser. The shared fixtures catch drift, but only after it has been written. With surfaces, the number of payloads grows from about ten to several dozen, and hand-written parsers on three sides stop being maintainable.

## What Changes

- **One schema** in `mobile/contract/`: every bridge payload (the version 1 publications and every version 2 message) is declared once, in a small JSON Schema subset. A generator with no dependencies (`scripts/bridge-contract.mjs`) writes the TypeScript types, the Kotlin classes with their `org.json` parsers and the Swift `Codable` structs. `make check` fails when the generated files are out of date.
- **The shared fixtures move** to `mobile/contract/fixtures/`, read by the web, Android and iOS tests from one place. The fixture test also validates each fixture against its schema.
- **Version 1 payloads migrate** to the generated types with no change in behaviour: reminders, widgets, geofences, system bars, focus, haptics, files, push and capture. The fixtures stay byte-identical.
- **Bridge version 2, alongside version 1.** A shell that lists the new capability `surfaces` gets a message channel on the same origin restriction as version 1. Messages are typed envelopes:
  - `query` with an `answer`: one view, once.
  - `subscribe` and `unsubscribe`, with `push`: a view whose new versions arrive as the data changes, numbered so a stale one can be dropped.
  - `intent` with an `answer`: a change the web app applies through its own operations, answering `applied` (with an undo token and its message), `queued` (offline, stored as operations) or `refused` (with a code and a message).
  - `event`: the web app's lifecycle (`ready`, `locked`, `unlocked`, `signed-out`, `navigated`, `theme`) and the shell's (`visible`, `hidden`, `memory-low`).
- **The first view, `counts`**: the open counts of Inbox and Today and the next timed task today, exactly the numbers the tab bar shows. It proves the channel end to end and is what the native tab bar needs first (`native-chrome-android`).
- **Version negotiation.** The web app speaks version 2 only with a shell that lists `surfaces` and states the schema version it was built with. A shell with an older schema gets the views and fields of that version, because every version 2 schema change is additive. A web app without version 2 leaves the shell on version 1, which keeps working.

Not **BREAKING**. No new environment variable, no op field and no server change. Version 1 stays supported for at least two releases after the shells that speak version 2 reach the stores (umbrella Migration Plan).

## Out of scope

- The views and intents of each surface: `native-today-android` adds `today` and the task intents, and later steps add their own.
- The theme payload's content and the native components: `native-kit`.
- Any change to the widgets' behaviour, the reminder schedule or background runs.
- A transport other than the web view's message channel (no local socket, no native database).

ROADMAP.md: "Native surfaces", phase 1.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: bridge version 2 beside version 1, one schema for every payload, the message channel and its guarantees, and the lifecycle events.

## Impact

- New: `mobile/contract/` (schema, fixtures, README), `scripts/bridge-contract.mjs` with its test, `web/src/generated/bridge.ts` (committed, generated), `mobile/android/app/src/main/java/app/opentodo/contract/` and `mobile/ios/Shared/Contract/` (generated).
- Changed: `web/src/lib/shell*.ts` (types from the generated file, the version 2 channel in a lazy module), `Bridge.kt`, `Bridge.swift` and the parsers they replace, the Android and iOS test resource paths, `Makefile` (`bridge-contract` and its check inside `make check`), `mobile/README.md`.
- Size: web first load +0.4 KB gzip at most (the capability check and a lazy import). The channel module loads only in a shell that lists `surfaces`. No app dependency is added.
