# Design: native-today-ios

## Context

- `native-today-android` (archived) defines the `today` view (its D1), the task intents (D2), cards (D4), selection and `covered` (D5), and the start from a kept view with its optimistic overlay (D6). `native-lists-android` made its surface generic (`ListSurface` follows `today`, or `list` for a route) and `native-lists-polish` added folds, a section's `+` and the menus. This change keeps all of them and changes only what iOS needs.
- `native-chrome-ios` gives the frame on iPhone: `FrameController` with its layers around the one `WKWebView`, the tab bar, the stack of screens, the edge swipe and the cold start.
- `native-kit` gives `TaskRow`, `PriorityCircle`, `PageHeader`, `SectionHeader`, `Sheet`, `EmptyState`, `UndoToast` and the swipe gestures in SwiftUI.

## Goals / Non-Goals

**Goals:** Today on iPhone equal to the Android native Today in content and behaviour, with iOS's own scrolling, haptics and accessibility; a surface `native-lists-ios` reuses as it is.

**Non-Goals:** the other lists, the native quick-add sheet, iPad.

## Decisions

### D1. The surface is a port of `ListSurface`

`Surfaces/List/ListSurface.swift` is the Android `ListSurface` in Swift: an `ObservableObject` that subscribes to `today` while shown, keeps the view, the optimistic overlay (`ListModel.swift`, the Android `ListOverlay` with its 10-second restore), the toast, the menus and the folds, and sends each action's `task` intent exactly as the view prepared it. It decides nothing about tasks. It takes the route as Android's does (`nil` for Today), so `native-lists-ios` adds lists without a second surface.

### D2. The screen

`ListScreen.swift` is a `ScrollView` with a `LazyVStack` keyed by row id, so the system's scrolling, bounce and scroll-to-top apply. Rows move, appear and leave with the kit's durations, and not at all under Reduce Motion. The page header collapses on scroll as the kit's `PageHeader` does. `.refreshable` is the pull to sync: it sends `sync` and ends when the intent is answered.

- **Swipe**: the kit's row swipe (`Gestures.swift`), right past its threshold completes with the success haptic, left offers scheduling (the row's `schedule` action, which opens the web date sheet).
- **Hold**: the row's actions in the kit's `Sheet`, with the selection haptic. The frame hides its tab bar while a sheet is open, as on Android.
- **Drag**: in a `reorderable` section, a hold that moves lifts the row and moves it by whole rows; the drop sends the view's `reorder` intent with the new neighbours. The same rule as Android's `ListModel.moved`.
- **Tap**: the row's route, sent as `navigate`, and the frame pushes the page.
- **VoiceOver**: each row reads its `a11y` text from the view, with its actions (complete, schedule, the menu) as custom actions, so no gesture is the only way to anything.

### D3. The layer in the frame

`FrameController` puts the screen in a `UIHostingController` layer above the web view and under the pictures, shown while the frame is hosted, the page is on Today at depth 0 and the page is not `covered`. The web view under it is hidden from VoiceOver meanwhile. Before the first view arrives the layer waits at most 400 ms (`WAIT_MS`), then the web Today shows. A screen pushed over Today slides over the frame's picture of the native list, taken from the layer (not the web view) while it is shown.

### D4. The start

The kept view is a JSON file beside the cold start's picture, written on going to the background and on every tenth view, under the picture's rules (`ColdStart.mayKeep`, the route and the day). At launch, when the screen kept was the native Today, the list is drawn from it with the tab bar, its intents wait in the channel's queue, and the first live view replaces it without a jump.

### D5. Haptics and motion

The success haptic on complete, the selection haptic on a hold and on lift, the light impact on a drop, through `UIFeedbackGenerator`, only when the device has haptics. Under Reduce Motion rows change without moving, and the swipe completes without the row sliding out.

## Data model, size and budget

- Data model: none. The kept view is device storage, never synced.
- Size: about 80 KB of Swift. The web app is unchanged.
- Interface budget: Today keeps the phone's chrome (the header and the tiles row), at most 7 properties per row and one vertical scroll region, as on Android.

## Risks / Trade-offs

- [`LazyVStack` cost on a 200-row Today on an older iPhone] → Rows are plain kit rows with stable ids; a CI test renders 200 rows within a budget, and the device check measures a fling with Instruments' hitches.
- [Drag in a `ScrollView` fights the scroll] → The drag starts only after a hold, as on Android and in the web app.
- [No device check before TestFlight works] → The simulator tests and gallery shots run in CI on every change. The device rows wait for `ios-distribution` 4.7, and the switch stays a beta.

## Migration Plan

Behind Native screens, as the frame. Rollback: the frame stops drawing the list layer, and the web Today shows.
