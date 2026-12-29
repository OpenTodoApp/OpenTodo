# Proposal

## Why

OpenTodo already has quick ways to add a task without opening the app: a notification and a tile on Android, Siri and Control Center on iPhone, the browser extension on a computer. They are easy to miss, because each is described on a different page.

## What Changes

- Settings → Capture starts with the fastest ways to add a task **on the device in hand**, and only those that work there, under a picture of the way pointed at.
- Each has its one control: turn on, add, see how, or get it.
- On Android the app asks the phone to add the tile or the widget, so nobody has to look for it.

Factory: OT-1464. The maintainer chose the look, "B · rows with a picture", from three designs (OT-1469, `Proposals/fastest-capture`).

## Out of scope

- A new way of adding a task, a global shortcut in the extension, the tile over the lock screen, Gemini.
- The start guide: the page is reached from Settings and its search.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `settings-navigation`: the group at the top of the Capture page.
- `native-shells`: the Android app asks the system to place its tile and its widget.

## Impact

- **Data model, sync, op schema, server, API:** none. Everything is this device's.
- **Bridge:** version 1 gains the capabilities `add-tile` and `add-widget` and one method. Older apps never list them; the page then shows the steps.
- **Privacy:** no request. The extension's store and Buddy are links a person opens.
- **Web bundle:** one component in the settings chunk, no dependency.
