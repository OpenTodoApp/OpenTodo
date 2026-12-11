# Native quick add on iPhone

The fourth step of phase 5 of the umbrella change `native-surfaces`. It translates `native-quick-add` (Android half, archived) and the sheet parts of `native-lists-polish` to the iPhone. The web side shipped with Android: the `quick-add` view and intent, `chrome.addTask`, the placeholders and the chip colours. So this change is the iPhone's half only.

## Why

With Native screens on, Today and the lists on iPhone are native, but the add button still opens the web sheet over them, and a section's "+" is not drawn. Adding a task is the most frequent action in the app; on Android the native sheet is up with the keyboard in one frame and tints as the person types.

## What Changes

- **The native quick-add sheet on iPhone**: the line with its recognised words tinted in their chips' colours, the chips with their ×, the misses, the dashed dates and the dashed Project and Label chips, the tool row (Date, Priority, Project, Label, More options, send), each tool's options in a sheet, the Undo toast, the line kept between opens. Every word, chip and option comes from the web app's preview.
- **Where it opens**: the add button where it adds a task (`chrome.addTask`), the Inbox hold, and a section's "+" in a native list, which is drawn again and adds into that section.
- **Fallbacks**: a locked account, a web app without the view and the add button in Notes open the web sheet, as on Android. More options opens the web sheet with the line.

Not **BREAKING**. No op field, no server change, no new environment variable, no change to the web app.

## Out of scope

- iPad (`native-tablet-ios`) and iOS 16.
- Notes, voice, files, a calendar date picker and Log a win in the native sheet (they stay in the web sheet, as on Android).

ROADMAP.md: "Native surfaces", phase 5.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: native quick add on iPhone.

## Impact

- New: `mobile/ios/OpenTodo/Surfaces/Add/` (`QuickAddSurface`, `QuickAddSheet`), tests `QuickAddSurfaceTests`.
- Changed: `Frame/FrameController.swift` (the add button, the Inbox hold, a section's "+", the sheet's layer), `docs/ios-app.md`, `mobile/README.md`, `mobile/contract/parity.json`.
- Size: about 25 KB of Swift. The web app is unchanged.
