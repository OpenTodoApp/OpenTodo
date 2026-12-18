# Design: native-default

## Decisions

### D1. The apps answer "on", always

`Prefs.nativeScreens` reads true and ignores writes on both platforms. The frame code, its tests and the `frame` event stay as they are: the frame keeps taking its setting from `FrameSettings` (iOS) and `Prefs` (Android), so the tests that drive it on and off still describe the frame. A stored value from an earlier version is left in place and never read.

### D2. The row shows only while off

The web app is served by the server, so it meets apps from before this change. It shows the Native screens row only when the app offers the frame and reports it off: a new app never shows it; an older app with it off shows it, and turning it on hides it. Nothing in the contract changes.

### D3. No way back in the app

The owner chose a feature, not an option. The way back from a bad native screen is a fixed release. The cold start already falls back to the page when its picture is missing, and the web views (board, calendar, settings, the task page) are still the page inside the frame.

## Risks / Trade-offs

- [A regression reaches everyone at once, with no switch to step around it] → ship in a minor release that can be followed by a patch; the skipped device rows in `mobile/AUDIT.md` stay listed to run.

## Interface budget

No new chrome: one Settings row goes away.
