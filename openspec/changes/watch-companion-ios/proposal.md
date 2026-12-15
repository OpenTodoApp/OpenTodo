# Apple Watch companion

Step of the umbrella change `native-surfaces`, phase 6, as its design D8 sets it out: a watch app that is a companion of the iPhone app. It shows the `today` view and sends `task` intents through the phone, which hands them to the web app's engine as the widgets and the frame already do. There is no Wear OS app (D8, decided 2026-12-11).

## Why

Checking off a task or adding one from the wrist is the quickest capture there is, and the one a web app can never reach. The tester script (D12) adds a task and completes one on the watch.

## What Changes

- **A watchOS target** (`OpenTodoWatch`, watchOS 10) in `mobile/ios`: Today's list (titles, times, the priority circle) from the phone's last `today` view, completing a task with haptics and optimistic drawing, and adding a task by dictation or the keyboard, sent to the phone as quick add's line.
- **WatchConnectivity** between the apps: the phone sends the `today` view's rows (application context) and receives intents (`complete`, `add`) as messages, or as queued user-info transfers while the phone app is not running. The phone answers them through the channel as the native Today does; when the app is closed it runs the engine in a hidden run, as Siri captures do (`apple-shortcuts`).
- **A complication** (WidgetKit, `accessoryCircular`, `accessoryRectangular`, `accessoryInline`): the next task and today's count, from the same data.
- **Done on mirrored reminders**: the phone's reminder notifications gain a Done action that the watch shows on the mirrored notification.

Not **BREAKING**. No op field, no server change, no new environment variable, no web change: the watch uses the `today` view and the `task` intent as they are.

## Out of scope

- A standalone watch app that syncs on its own or calls the server (D8): the watch never holds the account key or a token.
- Wear OS (D8).
- Lists other than Today, editing a task, and Focus on the watch.

ROADMAP.md: "Native surfaces", phase 6.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: Today and quick add on Apple Watch.

## Impact

- New: `mobile/ios/OpenTodoWatch/` (app, complication), `mobile/ios/OpenTodo/WatchLink.swift`, a target in `project.yml`.
- Size: a separate watch binary; the iPhone app grows by the link only.
- Needs: about three rented Mac days (watch simulator, pairing) and, before promotion, a real Apple Watch run (used is fine).
