# Native lists on iPhone

The third step of phase 5 of the umbrella change `native-surfaces`. It translates `native-lists-android` and `native-lists-polish` (both archived) to the iPhone, on the surface and screen `native-today-ios` built. The web side shipped with the Android changes: the `list` view, `navigated.list`, the `fold`, `fold-row` and `layout` intents, the `move` and `display` sheets, Process, a project's dot and header line. So this change is the iPhone's half only.

## Why

With Native screens on, Today on iPhone is native, but Inbox, Upcoming, projects and labels are still the web page inside the frame. Going from Today to the Inbox, the swipes, the hold and the scroll change feel. The phase's milestone is that the lists of daily use are all native on iPhone as they are on Android.

## What Changes

- **Inbox, Upcoming, a project in its List layout and a label** in the iPhone app are drawn by the native list screen of `native-today-ios`, from the `list` view for the route. Upcoming gets its week of day pills, which scroll to their day, and each day's events. A project gets its colour in the header's light, its dot, its header line, its sections with their folds, its completed tasks and its note as a card. A label gets its colour.
- **What the polish added on Android**: the Inbox's Process in the header, a parent's chevron that folds its subtasks, Display options and a project's other layouts in the header's menu, Move to project in the hold menu.
- **Instant switching**: the frame keeps the last lists' surfaces (the one shown and four more) with their last views, so a list the person comes back to is drawn at once, then live. A cold start draws the last native list left, Today or another, from its kept view.
- **Web where Android is web**: a project in another layout, the other lists, a card or a section that opens the list's own page (the note, the completed tasks in full) show the web page.

Not **BREAKING**. No op field, no server change, no new environment variable, no change to the web app. With Native screens off, every list is the web list.

## Out of scope

- The native quick-add sheet on iPhone (`native-quick-add-ios`), and with it a section's "+", which opens that sheet: until then the "+" is not drawn, and the add button opens the web sheet.
- iPad (`native-tablet-ios`) and iOS 16.

ROADMAP.md: "Native surfaces", phase 5.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: native Inbox, Upcoming, project and label lists on iPhone, and switching between them.

## Impact

- Changed: `mobile/ios/OpenTodo/Surfaces/List/` (the strip, the header's dot and hue), `Frame/FrameController.swift` (the lists by route, the kept list), `Kit/Chrome.swift` (the light's hue), `docs/ios-app.md`, `mobile/README.md`, `mobile/contract/parity.json`.
- Size: about 20 KB of Swift. The web app is unchanged.
