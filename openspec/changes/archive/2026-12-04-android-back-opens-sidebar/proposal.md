# Proposal

## Why

On Android, Back on the screen the app started on sends the app to the background. #2146 asks for Back there to open the sidebar first, so the sidebar is one Back away and the app is not left by accident; Back again with that sidebar open then leaves the app.

## What Changes

- **Back on the first screen opens the phone drawer.** The Android shell no longer leaves at once on its first screen: it asks the page, and a phone-width page with nothing open opens the drawer and keeps the app.
- **Back with that drawer open leaves the app.** The drawer Back opened has no history entry, so the next Back reaches the first screen again; the page declines, closes the drawer behind it, and the app goes to the background. The user is never more than two Backs from leaving.
- **A drawer opened any other way closes with Back, as today** (menu button, edge swipe, a bottom-tab swipe): it keeps its history entry.
- **New bridge capability `root-back`** (visible Android app only): the shell runs a fixed script that dispatches the cancelable event `opentodo:root-back` and reads whether the page cancelled it. Only a clear `true` keeps the app; any other answer, or none within 500 ms, leaves as before. An older shell never asks; an older page never answers, so either side alone keeps today's behaviour. Shared fixture `root-back.json`.

Not **BREAKING**. No op field, route, setting or environment variable.

## Out of scope

- iOS: it has no system Back.
- The installed web app in a mobile browser: the browser owns Back at the bottom of its history.
- A setting to turn it off.

## Capabilities

### Modified Capabilities

- `native-shells`: "Back stays inside the Android app" gains the first-screen drawer step.

## Impact

`mobile/android` (`Bridge`, `MainActivity`, `BridgeFixtureTest`), `web/src/lib/shell.ts`, `web/src/app/Shell.tsx`, `web/src/ui/overlay/useOverlay.ts`, the bridge fixtures, `docs/android-app.md`.
