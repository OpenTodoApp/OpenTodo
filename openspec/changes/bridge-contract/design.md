# Design: bridge-contract

## Context

- Bridge version 1 (`web/src/lib/shell.ts`, `Bridge.kt`, `Bridge.swift`): `window.opentodoShell` is injected by a document-start script on the configured origin only. On Android the methods ride a `WebMessageListener` (`androidx.webkit`), whose `JavaScriptReplyProxy` can also post back to the page. On iOS they ride `WKScriptMessageHandlerWithReply`. Native → page calls exist only as `evaluateJavaScript` for a few hand-written scripts (sign-in redeem, share hand-over, scroll to top).
- Payload types are written by hand in each language. The fixtures (`archive/2026-10-29-bridge-fixtures`) are produced by `web/src/lib/shellBridge.fixture.test.ts` into `mobile/android/app/src/test/resources/bridge/`, and the iOS tests read a copy.
- Rules that constrain the choice: no third-party runtime code in either app (native-shells D8, `checkDependencies`), Android parses with `org.json`, iOS uses `Codable`, and the web first-load budget is almost spent (umbrella Context).
- The umbrella's D2 and D3 define what views and intents mean. This design defines how they travel.

## Goals / Non-Goals

**Goals:** one source for every payload shape, a channel fast enough for live lists (a 200-row view under 5 ms of transfer on a mid-range phone), strict validation on both sides, and a version scheme where every change is additive.

**Non-Goals:** a general RPC system, binary encoding, streaming large blobs (attachments stay on the existing file paths), and any surface-specific view (each surface's change adds its own).

## Decisions

### D1. The schema: a small JSON Schema subset, one file per message family

`mobile/contract/schema/*.json` uses a subset of JSON Schema 2020-12 that maps cleanly to all three languages: `object` with `properties`, `required` and `additionalProperties: false`, `string` (with `enum`, `maxLength`, `pattern`), `integer`, `number`, `boolean`, `array` (with `items` and `maxItems`), `$ref` within the contract, and `oneOf` only with a `kind` discriminator. Each definition carries `x-since` (the schema version that added it) and a `description` that becomes the doc comment on every side.

Rejected: TypeScript as the source with a TS-to-Swift/Kotlin converter (it needs the TypeScript compiler API, and TS types are richer than what the other languages can mirror). Protocol Buffers (a runtime library on each side, which `checkDependencies` and the iOS rule forbid, and binary payloads that are harder to read in fixtures). Kotlinx Serialization (allowed under `org.jetbrains.kotlinx`, but it needs a compiler plugin and buys nothing over generated `org.json` code).

### D2. The generator: one dependency-free Node script

`scripts/bridge-contract.mjs` reads the schema and writes:

- `web/src/generated/bridge.ts`: types and tiny validators (`isToday(x): x is TodayView`) used only in tests and in the lazy channel module.
- `mobile/android/app/src/main/java/app/opentodo/contract/*.kt`: `data class`es with `fromJson(JSONObject)` and `toJson()`, rejecting unknown `kind`s and out-of-range values like the hand-written parsers do today.
- `mobile/ios/Shared/Contract/*.swift`: `Codable` structs and enums, added to the app, widget and share targets through `project.yml`.

The generated files are committed, so a reader sees them and a build needs no Node. `make bridge-contract` regenerates, and `make check` runs `scripts/bridge-contract.mjs --check`, which fails with the file names when anything is out of date. The script has its own test (`scripts/bridge-contract.test.mjs`) over a sample schema covering every construct.

### D3. Fixtures in one place

`mobile/contract/fixtures/` holds every fixture. The web test still produces them from the web app's code. It now also validates each fixture against its schema. Android's test resources and the iOS test bundle point at that folder (a Gradle `sourceSets` entry and an XcodeGen resource path), so no copy exists. The version 1 fixture names and bytes do not change.

### D4. The version 2 channel

- **Discovery.** A shell that supports version 2 lists `surfaces` in `capabilities` and adds `schema: <n>` (the contract version it was generated from) to `window.opentodoShell`. The web app opens the channel only when both are present and the account is signed in.
- **Transport.** Android: the existing listener gets a second object, `opentodoShellChannel` (the page sends with its `postMessage` and reads the shell's replies on its `onmessage`). Messages are JSON strings. Native → page messages use the stored `JavaScriptReplyProxy` of the top frame. iOS: a `WKScriptMessageHandler` named `opentodoChannel` for page → native, and `callAsyncJavaScript("window.__opentodoChannel.receive(m)", arguments: ["m": json], in: nil, contentWorld: .page)` for native → page. Both are restricted to the configured origin, as version 1 is.
- **Envelope.** `{ "v": 2, "id": "<uuid>", "kind": "query" | "subscribe" | "unsubscribe" | "intent" | "answer" | "push" | "event", "name": "<view, intent or event>", "args": {…}, "data": {…}, "seq": <n>, "error": { "code", "message" } }`. `id` pairs an `answer` with its request and a `push` with its subscription. `seq` grows per subscription.
- **As built on Android (task 3.4).** `SurfaceChannel` in `Channel.kt` holds the requests of the native surfaces and reads the page's answers, pushes and events with the generated `ShellChannelMessage`. The listener `opentodoShellChannel` keeps the reply proxy of each message from the top frame; what the shell sends before the page has spoken (after a load) waits, at most 64 messages. On `ready` the open subscriptions are sent again under the same ids, so a surface keeps its view across a reload or a new sign-in. Pushes carry `seq`; one not above the last is dropped. `visible` and `hidden` follow the activity's resume and pause, `memory-low` `onTrimMemory` from running-low. `surfaces` and `schema` are listed by the visible app, in debug and release builds (task 4.1). Verified on the CI emulator (API 34) by `BridgeTest.theChannelCarriesASubscriptionBothWays`, where a stand-in page answers `counts` and pushes; with the web view covered by a native view, 20 pushes 30 ms apart arrive with a median under 250 ms, which the test asserts (the figure is logged as `ChannelLatency`; the measurement on a real phone is a device check row of task 4.3).
- **As built on iOS (task 3.5).** `SurfaceChannel` in `OpenTodo/Channel.swift` behaves as the Android one, with `ContractRaw` for `args` and `data`. `ChannelPort` is the `opentodoChannel` handler in the page world, checked with `Bridge.accepts` (the configured origin's main frame), and sends with `callAsyncJavaScript` in `.page`; a committed navigation makes the channel wait for the new page. `visible`, `hidden` and `memory-low` follow `didBecomeActive`, `willResignActive` and the memory warning. Listed by the visible app in every build (task 4.1). Verified in the CI simulator by XCTest in a real `WKWebView` rather than an XCUITest: a stand-in page answers and pushes, and a 200-row payload is timed, logged as `ChannelTiming`: on the CI simulator, 10 messages of 200 rows took a median of 24 ms from the page's clock to decoded on the shell, the slowest 1.7 s (the first, while the web content process warmed up). The figure on the owner's iPhone is a device check row of task 4.3.
- **Limits.** A message is at most 512 KB. A view that would exceed it is paged by section (`args.page`). At most 16 subscriptions are open at once. The page drops messages from a shell over the limits and the shell drops messages from the page over the limits, each logging the reason locally.
- **Validation.** Both sides validate every message against the schema before acting. An invalid request gets an `answer` with `error.code: "invalid"`. An invalid answer or push is dropped and counted in Diagnostics.

### D5. Views, subscriptions and the engine's work

- A view is computed by a registered **view provider** in the web app: a pure function from the local database (through the same live queries the screens use) to the view's schema type. `subscribe` wraps it in the app's existing live-query mechanism. A change to the underlying rows recomputes the view, and the provider sends a `push` only when the result differs (by a structural hash).
- Push coalescing: at most one push per subscription per animation frame (16 ms). A burst of sync writes becomes one push. As built (task 3.2): a 16 ms timer, not `requestAnimationFrame`, which a web view covered by a native surface may stop calling. The first value of a subscription goes out at once, as its answer with `seq` 0; later values as pushes, only when the value differs (compared as JSON text).
- Providers run on the web view's main thread. Each is measured in the vitest perf suite (`vitest.perf.config.ts`) against the 10,000-task account. Budget: 8 ms for a 200-row view (umbrella D2).

### D6. Intents

- An intent is handled by a registered **intent handler** that calls the same functions the phone screens call (for example `completeTask(id, { source })`). The answer is `applied` with `{ undo: <token>, message }`, `queued` when offline (the operations are in the outbox, which is the normal local-first case and treated as success by surfaces), or `refused` with a code from a closed list (`not-found`, `locked`, `forbidden`, `invalid`, `conflict`).
- `undo` is itself an intent that takes the token. Tokens live in the web app's existing undo stack, so an Undo on a native toast and Ctrl+Z on the web are the same entry.
- Idempotence: each intent carries the envelope `id`. The web app remembers the last 200 ids for 10 minutes and answers a repeat with the first answer, so a resend after a web view reload never applies twice.

### D7. Events

- Web app → shell: `ready` (after the local database opened and the first sync state is known), `locked` and `unlocked` (encrypted accounts), `signed-out`, `navigated` (`{ route, title, canGoBack }`, used by the native frame), `theme` (content defined by `native-kit`), and `server-upgraded` (the web app is about to reload itself).
- Shell → web app: `visible`, `hidden` (the app went to the background or the web view was covered by a surface; the web app keeps syncing but stops animations) and `memory-low`.
- An event is fire-and-forget. A shell that does not know an event name ignores it.
- As built (task 3.3): `ShellChannelHost` (lazy, mounted by `ShellChannelGate` beside the signed-in app only in a shell offering the channel) serves `counts` and sends the events. `ready` once the tasks are loaded; `locked` and `unlocked` on a change of the lock; `navigated` after each route change, with the document title and `canGoBack` as `history.length > 1` until `native-chrome-android` needs better; `server-upgraded` when a newer release is installed and the page asks to reload; `signed-out` when the signed-in app unmounts, which also closes the channel. The shell's `visible`, `hidden` and `memory-low` reach listeners (`on`), which no screen uses yet.

### D8. The proving view: `counts`

`counts` = `{ inbox: number, today: number, nextTimedToday: { id, title?, time } | null, locked: boolean }`, computed with `useTabCounts` and `nextTimedToday` (`web/src/app/tabCounts`). Titles follow the encrypted-account rule. It is small, live, used by the native tab bar first, and exercises subscribe, push, coalescing and locked states.

As built (task 3.1): the contract has no `null`, so `nextTimedToday` is an optional field, absent when there is none. While locked both counts are 0 and there is no next task. The view comes from `shellCounts` in `web/src/app/tabCounts.ts`, the same counting as the tab bar (`tabCountsOf`). `args` and `data` in the envelope are payloads (`x-payload`) read with the definition `x-channel` names for the message's name, so the envelope is checked once and each view, intent and event keeps its own definition. An error `code` is optional: a code the shell does not know reads as absent and the request still failed; `limit` joins the closed list for a request over the channel's limits (the 17th subscription).

### D9. Versioning

- The contract has an integer version (`mobile/contract/VERSION`), raised by every change that adds a definition or a field. Additions only: a field is never renamed, retyped or made required later. A field that is no longer used stays, marked `deprecated` in its description, as op fields do.
- The web app sends only views, fields and events the shell's `schema` version knows (the generator emits a per-definition `since` table the web app filters with). The shell ignores unknown fields.
- Reading is tolerant where the additive rule needs it (learned in pull request 2): an enum value a shell does not know, or another value in an optional `const` field such as `urgent: true`, reads as absent; an unknown enum value in an array is dropped. Only a required field refuses the payload. Lists of items (reminders, regions) are read item by item, so one bad item never drops the others.
- The widget readers stay hand-written (learned in pull request 3): Android's `WidgetModel` and iOS's `WidgetPublication.Publication` read the widget data section by section, so a malformed Inbox or Upcoming section empties that widget only, never the Today widget. A whole-payload contract read would lose that. They keep their tolerant readers; the contract still guards them, because the fixture tests check that every widget payload the web app builds follows `ShellWidgetData`, and both apps' contract tests decode the same fixtures.

## Data model, size and budget

- Data model: none. No op field, no synced preference, no storage.
- Web first load: the capability check and the dynamic import of `shellChannel.ts`, at most 0.4 KB gzip. The channel module, the providers and the generated validators are in a lazy chunk loaded only in a shell that lists `surfaces`.
- Apps: generated code replaces the hand-written parsers. No dependency, no measurable size change.
- Server, container image and memory: unchanged.
- Interface budget: no screen changes.

## Risks / Trade-offs

- [The generator is a new tool to maintain] → It is one file with a test, it emits plain code, and the output is committed and reviewable. If it ever blocks, the generated files can be edited by hand for one release.
- [`evaluateJavaScript` and `callAsyncJavaScript` throughput on iOS] → Benchmarked in task 3.4 with a 200-row view. If it is slow, the page pulls batches through the reply handler instead of being pushed (same envelope).
- [The web view is throttled while covered by a surface] → `hidden` is sent only when the app goes to the background, never when a surface covers the web view. Android keeps the web view attached and `onResume`d. iOS keeps it in the hierarchy beneath the surface. Task 3.4 measures push latency while covered.
- [A compromised page could send intents] → It is the same page that already owns the data. Version 2 adds no power the page does not have, and the shell never executes anything a message names.

## Migration Plan

Shipped in three pull requests: (1) schema, generator and fixtures with version 1 migrated, which is behaviour-neutral, (2) the channel behind `surfaces` in debug builds only, and (3) `surfaces` in release builds with `counts`. As built: (2) and (3) are one pull request, since no surface reads the channel yet and the web app answers it only through `counts`. Rollback: drop `surfaces` from the shells' capabilities.
