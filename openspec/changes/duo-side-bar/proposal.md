# Proposal

## Why

On iPhone Duo, Apple's guidance puts an app's bars in a strip on the side: on the outer display and on the inner display held sideways the tab bar and toolbars go to the right edge, in split view to the outer edge, and only the inner display held upright keeps horizontal bars ([Design for iPhone Duo](https://developer.apple.com/videos/play/tech-talks/111466/), [Raise the bar with iPhone Duo](https://developer.apple.com/videos/play/tech-talks/111462/)). Only the system's containers move by themselves; the iOS frame draws its own tab bar and tablet rail, so on Duo they stay at the bottom and on the left (#3581).

## What Changes

- With Native screens on, the iOS frame reads the edge the system keeps for bars (`verticalBarEdge`, iOS 27.1) and draws there: the phone's tab bar as an upright strip (tabs, then Add, at the strip's foot), the tablet rail on that edge with a task's panel beside it.
- On an iPhone's inner display held upright (the tablet layout on a phone), the rail lies along the bottom.
- Everything else stays: other iPhones, iPads, Android, the web app, and the Native screens off.

Out of scope: moving the page's own Search into the strip (the prototype showed it there; the page keeps it in its header), the system's own column (status bar and Live Activities) and its overflow menu, sheets on the side. No op field, route, setting, environment variable or dependency.

Roadmap: none (device support); GitHub issue #3581.

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

`mobile/ios/OpenTodo/Frame/TabBar.swift` and `FrameController.swift`; tests in `FrameTests.swift`. Device support, so within the scope rule (enhancements, bugs, multi-device).
