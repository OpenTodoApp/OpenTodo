## Why

Android Back opens the phone sidebar only when there is no previous screen, then leaves the app on the next Back. A dedicated left-edge gesture makes the sidebar reachable from deeper screens and lets the Back button or right-edge gesture return directly from the first screen.

## What Changes

- On Android phones, a completed system swipe from the left edge opens or closes the sidebar on the current screen.
- The Back button and a right-edge swipe dismiss an open sidebar first. With the sidebar closed, Back goes through history or leaves the app from the first screen.
- Keep the existing menu button, tablet behavior and support for earlier shells.

## Capabilities

### Modified Capabilities

- `native-shells`: distinguish a completed left-edge system gesture from ordinary Back.

## Impact

Android predictive Back and the web phone drawer. No data, public API, dependencies or settings change. Roadmap: Android sidebar gestures. This follows up on #2540.
