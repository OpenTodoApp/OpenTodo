# Design: native-tablet-ios

## Context

- `native-tablet-android` (archived 2026-12-12) decided the layout, the `sidebar` view, the pane, the keyboard and quick add for Android tablets. Its decisions D1 to D6 hold here unless this design says otherwise; the web half (`sidebarView`, `frame.sidebar`, `navigate.replace`) is shared.
- The iOS frame (`native-chrome-ios`) draws on an iPhone only: `NavStack.framed(setting:phone:onServerPage:)` takes `phone` from the idiom.
- `tablet-shells` (iPad half) keeps the web view's state across Split View, Stage Manager and rotation.

## Goals / Non-Goals

**Goals:** the iPhone's native set on iPad and wide iOS windows, laid out as on Android and on the web at each width; a hardware keyboard that works as in the browser; no state lost on a size change.

**Non-Goals:** a native task page, native sidebar editing, multiple windows, iOS 16.

## Decisions

### D1. The width decides, not the idiom

`framed(setting:phone:onServerPage:)` becomes `layout(setting:widthPt:onServerPage:)`, returning `none`, `phone` or `tablet(detail:)` with Android's numbers: phone below 600 pt, sidebar and content from 600, sidebar, list and detail from 900; the sidebar is its 72 pt rail while the list would keep less than 400 pt (Android's rule, kept on 2026-12-12). An iPad in a narrow Split View gets the iPhone frame; an iPhone never reaches 600 pt. The frame lays out again on `viewWillTransition(to:with:)` and on a trait change, without recreating its surfaces.

### D2. The sidebar in SwiftUI

`SidebarSurface` subscribes the `sidebar` view and keeps local folds until the next view confirms them, as `SidebarSurface.kt`. `SidebarScreen` draws destinations, groups and the menu with the kit's rows, the system's list selection colour for `selected`, and the same fold and navigate intents. It is a plain SwiftUI list in the frame, not a `UISplitViewController`: the split controller's own column rules (its widths, its collapse below a regular width, its back button) would disagree with D1 and with the web layout.

### D3. The pane

The detail pane is the web view, sized to the pane, as on Android (`native-tablet-android` D3). The frame sends `frame` with `sidebar: true`, so the page leaves out its sidebar and drawer, and opens a second task with `replace`. Closing the task brings the page back to its list route and shows the pane's empty state.

### D4. The keyboard

A focused native row takes Up, Down, Enter, Space and Delete (`native-tablet-android` D4), through SwiftUI's `focusable` and `onKeyPress` (iOS 17). Every other key, and every key with Command, Control or Option, goes to the web view: the frame's `pressesBegan` hands the `UIPress` events it doesn't use to the web view, which receives them as the browser does. `KeyCommands.swift`'s menu commands stay as they are.

### D5. Quick add

From 600 pt the native quick-add sheet is presented as a `.formSheet` 560 pt wide, near the top, as Android's dialog and the web dialog on a tablet.

## Risks / Trade-offs

- [No iPad in the project] → The checks run on the iPad simulator on a rented Mac or on the CI's macOS runner, recorded as such (umbrella "Device checks name the hardware"). A real iPad run is optional before `native-default`.
- [The web view does not take presses it is not first responder for] → The frame makes the web view first responder for the press when a native row has no focus, and the CI test sends a `q` from a focused list to check it.
