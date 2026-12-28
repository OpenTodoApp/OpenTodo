# Proposal

## Why

#3864 (reported on Reddit): on iPhone with Native screens on, sharing a link from Safari or another app opens OpenTodo but no capture screen shows, so nothing can be saved. The capture screen (`/share`) is drawn by the web app without its shell, so it never tells the native frame where it is: the native list a launch draws from its kept view stays over it for good, and a list open before the share keeps the frame waiting. Android had the same bug and was fixed in #3527; iOS was not.

Roadmap: none; GitHub issue #3864.

## What Changes

- On iOS, the frame steps aside on the capture screen as it does on a sign-in page of another origin, and the native list a launch drew goes with it, as on Android.

## Capabilities

### Modified Capabilities

- `share-capture`

## Impact

- `mobile/ios/OpenTodo` (`ShareMap.swift`, `ShellView.swift`, `Frame/FrameController.swift`); iOS unit tests.
