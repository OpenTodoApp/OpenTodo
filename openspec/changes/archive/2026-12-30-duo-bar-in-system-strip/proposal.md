# Proposal

## Why

On an iPhone Duo's outer display the system keeps a column on the side for the status bar (time, signal, battery), and Apple's guidance puts the app's tab bar in that same column, under the status items ([Raise the bar with iPhone Duo](https://developer.apple.com/videos/play/tech-talks/111462/)). OpenTodo's frame (duo-side-bar, #3581) draws its tab bar in an 80 pt strip of its own beside that column, so the page and the native list lose both: on a 461 pt wide display about 165 pt, more than a third of the width, and the column on the edge stays almost empty. A Reddit user's screenshot of the Projects page on 1.32.0 or later shows it (the list ends at about 61% of the width, then our bar, then a strip with only the time and battery). The double count of the safe area fixed by #3817 was a different, native-list-only part of the same report.

## What Changes

- On the side, the phone's tab bar stands in the system's own column (the safe area on that edge), centred across it and at its foot; the page and the native list lose that column only once. Where the safe area on that edge is narrower than the bar, the strip keeps the bar's own 80 pt.
- Nothing else moves: the tablet rail, other iPhones, iPads, Android, the web app and Native screens off.

No op field, route, setting, environment variable or dependency.

## Impact

`mobile/ios/OpenTodo/Frame/FrameController.swift` (strip and list insets), `mobile/ios/OpenTodo/Frame/TabBar.swift` (the bar's placement in its host), `FrameTests`.
