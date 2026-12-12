## Why

A thought often comes away from the desk: walking, driving, with the phone locked. Writing it down should take one step from the home screen or one sentence to Siri, not opening the app and finding the notes page first.

## What Changes

- The app icon's quick actions gain **Voice note**, before Change server, on Android and iOS. It opens the notes page with the recording sheet up.
- iOS App Shortcuts gain **New note** and **New voice note**, so Siri, Spotlight, the Action Button and the Shortcuts app offer them without setup.
- Both open the web app's own launch addresses (`/notes?new=1`, `/notes?record=1`), as Add task opens `/?add=`. No new bridge method, no note semantics in Swift or Kotlin.

## Capabilities

### New Capabilities

### Modified Capabilities
- `native-shells`: notes from the app icon and from Siri.

## Impact

- iOS: `AppShortcuts.swift` (two intents, two phrases), `AppModel` (`opentodo://voice-note`, the `voice-note` quick action), Info.plist and project.yml, the phrase and title translations.
- Android: one static shortcut, its icon and labels in every language.
- The open change `icon-quick-actions` lists Voice note among its actions. No server or web change.
