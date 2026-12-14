## Context

The shells already open web addresses from outside the app: the widgets and the icon's quick actions use `opentodo://…` (iOS) and `opentodo-open:<path>` (Android), and the App Shortcuts of `apple-shortcuts` set `AppModel.pendingPath`. The web app already handles `/notes?new=1` (create a note and open it) and `/notes?record=1` (open the recording sheet, from the installed web app's manifest shortcut).

## Decisions

### D1. Only addresses, no bridge

Each action opens a web address. The note is created and the recording made by the web app, offline as usual, so nothing about notes is written in Swift or Kotlin and nothing new crosses the bridge.

### D2. Voice note on the icon, New note only through Siri

Most launchers show four icon actions. Add task and Today stay first, Change server stays last, so one slot is left; Voice note takes it, because recording is the case where opening the app and navigating costs most. New note is a Siri and Shortcuts action on iOS; on Android it stays one tap away in the app.

### D3. The recording starts with a tap

The sheet opens ready; recording starts when the person taps record, as in the app. A launch from the icon is not a gesture inside the page, and a silent start would surprise.

## Risks / Trade-offs

- The Swift and Kotlin parts are compiled only in CI; the device run is listed under "Not run" in `mobile/AUDIT.md` until someone runs it.
