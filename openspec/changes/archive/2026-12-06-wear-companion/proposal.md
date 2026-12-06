# Change: Wear OS companion app

## Why

Users want to glance at today's tasks, tick off items, check in habits, and capture new tasks by voice directly from their Wear OS watch without pulling out their phone.

## What Changes

- Add a `:wear` module under `mobile/android/wear` sharing the phone app's `applicationId` (`app.opentodo`, `.debug` for debug builds) and connecting over Google Play Services Wearable Data Layer (`play-services-wearable`).
- Keep the default GitHub/F-Droid phone `release` build 100% AndroidX-only (no Play Services): `WearSync` delegates to a compile-time `WearTransport` enabled in `debug` and Google Play (`-Popentodo.play=true`) / `-Popentodo.wear=true` builds, with a no-op stub for F-Droid.
- Phone → Watch: pushes the published widget snapshot (`/opentodo/snapshot`) whenever `WidgetStore.publish` updates, keeping E2E-encrypted accounts working with zero separate watch sign-in.
- Watch → Phone: sends `/opentodo/action` messages (`complete`, `add`, `habit`, `refresh`) handled by `WearListenerService` on the phone through OpenTodo's existing background op-log paths (`WidgetStore.complete`, `QuickAddNotification.addPath`, `HiddenRun`).
- Watch surfaces:
  - Compose for Wear OS app (`MainActivity`): rotary-scrollable **Today** list with priority circles, one-tap completion, **Voice Quick Add** (`RemoteInput`), and **Habits** page with streaks and check-in.
  - **Wear OS Tile** (`OpenTodoTileService`): Today count, up to 3 next tasks, and a `+ Add` voice capture button.
  - **Watchface Complication** (`OpenTodoComplicationService`): `SHORT_TEXT`, `LONG_TEXT`, `RANGED_VALUE`, and `SMALL_IMAGE` showing today's remaining count and next task.
