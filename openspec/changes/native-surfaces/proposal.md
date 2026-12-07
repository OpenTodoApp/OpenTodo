# Native surfaces: native screens on one engine, on phones, tablets and watches

## Why

People like the phone screens, and they ask for more: apps for iPhone, Android, tablets and watches that feel made for the device. Two plans got us here, and both have reached their limit:

- **The shells** (`native-shells`, `ios-shell`): Kotlin and Swift apps around the web app. They already carry about 13,000 lines of native code (reminders, widgets, push, offline start, biometric unlock, the versioned bridge) and about 9,000 lines of tests.
- **The feel plan** (`mobile-native-feel`): its steps have shipped (press feedback, touch input, haptics, page transitions, swipe back, status-bar tap, keyboard bar, tablet layouts). What testers still notice is the ceiling of a web view: the scroll and the gestures are close to native, but not native. A web view also cannot reach a watch at all.

The React Native app was removed on 2026-11-21 because a second UI that also had to carry the data layer was not sustainable (`archive/2026-11-21-app-sign-in`). That reason still holds for the **engine**: sync, the op log, end-to-end encryption and the quick-add parser must exist once. It no longer holds for the **drawing** of a few screens. A screen that only draws what the engine computed is small, and the AI-assisted workflow this project uses makes it cheap to write and keep in step on two platforms.

So the plan changes from "make the web view feel native" to **"one engine, native surfaces"**. The web app stays the only brain. The screens people use every day are drawn natively, and so are the watch apps. Everything else stays web, inside the same app.

## What Changes

This is an umbrella change. It holds the architecture, the rules every step follows, the order, the calendar and the measure of success. Each step is its own OpenSpec change with its own proposal, design, delta specs and tasks, applied and archived on its own. Like `mobile-native-feel`, this change adds only the requirements every step shares.

- **A new capability, `native-surfaces`.** A native surface is a screen or a watch view drawn by a shell from data the web app computed. It never reads or writes synced data itself, and every change it makes is an intent the web app applies through its own operations. It always has a web equivalent and a way back to it. It follows the account's theme, language, text size and reduced motion. It treats an encrypted account's plaintext as the widgets already do. These rules are written once here and inherited by every step.
- **Harmonizing what exists** (phase 0, no code). `mobile-native-feel` is closed: its last open steps move here, and its measure of success becomes this plan's. `tablet-shells` and `focus-live-activity` continue as steps of this plan. The device runs that keep about fifteen mobile changes open are gathered into one sweep. `ROADMAP.md`, `mobile/AUDIT.md`, `mobile/README.md` and `AGENTS.md` describe the new architecture. Stale references to the removed React Native app are cleaned up.
- **The steps, in seven phases** (calendar in design D9):
  - **Phase 1, foundations:** `bridge-contract` (bridge version 2: one schema, generated types for TypeScript, Swift and Kotlin, and live queries, intents and events) and `native-kit` (tokens, the account's theme at runtime, and the shared row, circle, section and sheet components in Compose and SwiftUI). Screenshots of SwiftUI surfaces come from CI on every pull request, because the project has no Mac with Xcode.
  - **Phase 2, the Android frame and Today:** `native-chrome-android` (a native tab bar, add button and navigation stack that host the web pages) and `native-today-android` (the first native list), behind the device switch **Native screens**.
  - **Phase 3, the Android daily set:** `native-lists-android` (Inbox, Upcoming, a project, a label) and `native-quick-add` (a native quick-add sheet on both platforms, with the parse coming from the web app).
  - **Phase 4, Android tablets and Wear OS:** `tablet-shells` (existing), `native-tablet-android` (list and detail side by side) and `wear-companion` (a Wear OS app with a tile, a complication, today's list, completing a task and adding one by voice).
  - **Phase 5, iPhone and iPad:** `native-chrome-ios`, `native-today-ios`, `native-lists-ios` and `native-tablet-ios`. Mostly a translation of the Android steps, checked by CI screenshots, TestFlight on the owner's iPhone, and rented Mac days.
  - **Phase 6, Apple Watch:** `watch-companion-ios`, the Wear OS app's counterpart (WatchConnectivity, complications, voice capture).
  - **Phase 7, beyond:** native screens on by default, App Intents that complete and search through the engine, the task page in native, and more screens only by the promotion rule (design D7).

Not **BREAKING**. No new environment variable. No op field and no change to the op log format: every surface writes through the web app's existing operations. The server does not change for this plan. The bridge gains a version 2 alongside version 1, and an older shell or an older web app keeps today's behaviour.

## Out of scope

- A second engine: sync, the op log, encryption, the quick-add parser, recurrence and the rules stay in the web app. No Kotlin Multiplatform core and no Swift or Kotlin port of `web/src/lib/sync`.
- Rewriting screens that are rarely used or that change often: Settings, the assistant, integrations, the theme editor, statistics, the calendar's setup screens, notes. They stay web inside the app.
- The desktop shell (`desktop-shell`) and the browser extension.
- Removing the web phone screens: the installed web app and browsers keep them. A native surface replaces a web screen only inside the apps.
- A Google service in the F-Droid build. The Wear OS channel and its consequences are decided in design D8.
- Any change to the server, its routes or its image.

ROADMAP.md: a new milestone, "Native surfaces". It continues "Shells that feel native" and takes in `tablet-shells` and `focus-live-activity`.

## Capabilities

### New Capabilities

- `native-surfaces`: what a native surface is and the guarantees every one of them keeps (one engine and intents only, a web fallback, theme and accessibility, encrypted accounts, device checks, promotion to default).

### Modified Capabilities

None in this change. The steps modify `native-shells` (bridge version 2, the native frame) and extend `native-surfaces`.

## Impact

- Planning and docs only in this change: `openspec/changes/*`, `ROADMAP.md`, `mobile/AUDIT.md`, `mobile/README.md`, `AGENTS.md` and `docs/contributing/`.
- The steps touch `mobile/android` (Jetpack Compose arrives as an AndroidX dependency, so the "AndroidX only" rule holds), `mobile/ios` (SwiftUI, no third-party code), a new `mobile/wear` module and a watchOS target, `web/src/lib/shell*` (bridge version 2), and a new `mobile/contract/` for the schema and its generator.
- CI: an iOS screenshot job on pull requests that touch `mobile/ios`, and a Wear OS build in the Android job.
- Store listings gain tablet and watch screenshots. Play and the App Store declare watch support.
