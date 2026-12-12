# Native screens on iPad

Step of the umbrella change `native-surfaces`, phase 5 (iPhone and iPad). It translates `native-tablet-android` (archived 2026-12-12) to the iPad, on the frame, lists and quick add that `native-chrome-ios`, `native-today-ios`, `native-lists-ios` and `native-quick-add-ios` build for the iPhone. The web side shipped with the Android change: the `sidebar` view, `frame.sidebar` and `navigate.replace`. So this change is the iPad's half only.

## Why

With Native screens on, the iOS frame draws only on an iPhone (`NavStack.framed(setting:phone:onServerPage:)`): an iPad, and an iPhone app in a wide window, show the web app as if the setting were off. The Android tablet now has the native sidebar, list and task pane; the iPad should match it, as the umbrella's phase 5 milestone says.

## What Changes

- **The tablet frame on iPad.** From 600 pt of window width, with Native screens on, the frame draws a native sidebar (SwiftUI, from the `sidebar` view) in place of the tab bar and the drawer, and the native list beside it. From 900 pt it adds a detail pane that hosts the web task page beside the list. Below 600 pt (a narrow Split View or Slide Over) the iPhone frame applies. The widths are the web app's and Android's (`native-tablet-android` D1), so the three layouts match.
- **List and detail.** From 900 pt, opening a task from a native list shows it in the pane with `navigate` `replace`, keeps the list's scroll and marks the open row. Back (the close, Esc, the swipe) closes it before leaving the list.
- **Hardware keyboard.** Up, Down, Enter, Space and Delete on a focused native row, as on Android (D4); every other key and every key with Command, Control or Option reaches the web app's shortcuts through the web view, so the shortcut list stays the web registry's. `KeyCommands.swift` keeps its Command shortcuts.
- **Resize, rotation, Split View and Stage Manager** keep the route, the open task and the list's scroll, building on `tablet-shells` (iPad half).
- **Quick add** shows the native sheet as a centred form 560 pt wide from 600 pt.

Not **BREAKING**. No op field, no server change, no new environment variable, no change to the web app. With Native screens off, or against a web app without the `sidebar` view, an iPad shows the web app as today.

## Out of scope

- A native task page (`native-task-page`, phase 7, only by the promotion rule).
- Dragging a task onto a sidebar project, editing the sidebar natively, more than one window of the app.
- Pointer hover states beyond the system's own (the web pages keep theirs).

ROADMAP.md: "Native surfaces", phase 5.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: the native frame, lists and quick add on iPad and wide iOS windows.

## Impact

- New: `mobile/ios/OpenTodo/Surfaces/Sidebar/` (`SidebarSurface.swift`, `SidebarScreen.swift`).
- Changed: `Frame/NavStack.swift` (the width rule), `Frame/FrameController.swift` (one frame, phone or tablet layout), the list screen (keyboard focus and the selected row), the quick-add host (centred form), `docs/ios-app.md`.
- Size: about 0.1 MB in the app. Web first load unchanged.
- Needs: `native-lists-ios` and `native-quick-add-ios` merged, and `tablet-shells` (iPad half).
