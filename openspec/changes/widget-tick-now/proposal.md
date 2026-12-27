# Proposal

## Why

A person who works with OpenTodo almost only from the iPhone's Home Screen widget finds that the widget forgets their ticks (issue 3745). On iPhone a tap on a widget's circle only hides the row and queues the completion: a widget cannot start the app, so the web app completes the task the next time the app is opened or when iOS grants the app a background refresh. iOS asks for that refresh hourly but grants it far less often to an app that is seldom opened, which is exactly this person's app. Until then every other device still shows the task open, and once a refresh took the tick and did not apply it, the row comes back after 30 minutes.

iOS 17 can run a widget button's intent in the app's own process, in the background, when the intent is a Live Activity intent and is part of the app. The app already completes tasks from Siri that way, in a hidden run of the web app.

## What Changes

- **A tick on an iPhone widget is applied at once.** The circle's intent (Today, Today list, Inbox and Project widgets, and the Today widget's Done) runs in the app's process: it hides the row as before and starts a hidden run of the web app at the completion address right away, so the task is completed on the server within seconds when the phone is online. The run publishes the widget data again, so the widget also shows what changed on other devices.
- When the run cannot happen (offline, the app's background time ran out, a run already going), the tick waits as before and goes with the next run, the next opening or the next background refresh.

Nothing changes in how the widgets look. No op, route, field or variable is added; the web app's completion address and the queue are the ones in use. Nothing is **BREAKING**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: "Completing a task from the iPhone Today widget" applies the tick at once.

## Impact

- iOS: `CompleteTaskIntent` moves to `Shared/WidgetIntents.swift`, in both the app and the widget extension, and adopts `LiveActivityIntent`; the app sets what it does in `AppDelegate` (`WidgetCompletions.applyNow`). The Xcode project lists the new file in both targets.
- Docs: the widgets section of `docs/ios-app.md`, `SECURITY.md` unchanged (no new request: the hidden run is the one the app already makes). Changelog fragment.
