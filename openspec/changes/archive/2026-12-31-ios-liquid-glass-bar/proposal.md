# Proposal

## Why

On iOS 26 and later Apple's own bars are Liquid Glass: they take the colours of the page under them and react to a touch. The iOS frame draws its own tab bar (native-chrome-ios D5), so it keeps the opaque capsule of the Android and web bars and looks out of place beside the system's sheets, menus and keyboard. A user asked for Apple's navigation components for this reason (#3579). Apple's system tab bar would lose what the bar does today: the person's four places, the holds on Inbox and Today, the minimised bar and the side strip on iPhone Duo. So the bar stays ours and takes Apple's glass.

## What Changes

- From iOS 26, the iPhone's tab bar, its add button and the tablet rail are drawn in Apple's Liquid Glass (`glassEffect`, interactive); the add button is glass tinted in the accent; the current place sits on a faint wash instead of a raised pill. The bar and the add button are one glass group, so they blend and morph together when the bar minimises.
- Before iOS 26 nothing changes.
- Everything the bar does stays: places, order, counts, holds, minimising, Reduce Motion, the side strip on iPhone Duo, accessibility names.

Out of scope: Apple's system `TabView` tab bar, glass on Android or the web app, the page's own header, sheets and menus. No op field, route, setting, environment variable or dependency.

Roadmap: none (device support, an enhancement within the scope rule); GitHub issue #3579.

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

`mobile/ios/OpenTodo/Frame/TabBar.swift`; a test in `FrameTests.swift`.
