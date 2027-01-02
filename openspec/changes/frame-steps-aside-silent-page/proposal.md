# Proposal

## Why

An iPhone Duo tester on TestFlight sees the web app's own bar at the bottom, no Native screens switch, a Back swipe that glitches, screens that jump and a bar that hangs mid-screen. All of it fits one state: the iPhone's frame hosts the page, but the page never speaks on the native channel. The frame then keeps its edge swipe (which goes back through the web view when the channel is down) under the web app's own bar and screens, and the two fight. Why the channel stays silent on that device is not known yet.

## What Changes

- On iPhone, when a page of the server has finished loading and has said nothing on the native channel within 10 seconds, the frame steps aside: the web app's own bar, Back and screens serve alone, as with Native screens off.
- The frame comes back as soon as the page speaks (`ready` or `navigated`); a new page is trusted again until its own wait ends.
- Nothing changes while the channel works, on Android, or in a browser.

No op field, route, setting, environment variable or dependency.

## Impact

`mobile/ios/OpenTodo/Frame/FrameController.swift`, `mobile/ios/OpenTodo/ShellView.swift`, `FrameTests`.
