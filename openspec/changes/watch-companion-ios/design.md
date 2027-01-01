# Design: watch-companion-ios

## Context

- Umbrella D8: watches are companions; they never sync, never hold the key, never call the server; titles only while the phone's account is unlocked, counts only when locked.
- The iPhone app has the `today` view and the `task` intent through the channel (`native-today-ios`), and hidden runs of the engine for Siri captures and widgets.

## Decisions

### D1. The phone is the only way in

`WatchLink` (phone side) owns the `WCSession`. It forwards the rows of the latest `today` view (title, time, priority, done, the `complete` action's task intent) as the application context, at most every 2 s and only when changed, and an empty list with the counts while the account is locked. Intents from the watch arrive as messages (`sendMessage` while reachable, `transferUserInfo` otherwise) and are sent on the channel as the native Today sends them; a closed app takes them in a hidden run, as `AddTaskIntent` does.

### D2. Optimistic and idempotent

The watch draws a completed row at once and keeps it until the next context leaves it out (the overlay rule of `native-today-android` D5). Each intent carries an id; the phone ignores an id it already handled, or one it is still handling (it waits for that answer), so a retried transfer completes once.

### D3. Add by voice

The watch's add opens the system text input (dictation, scribble, keyboard). The line goes to the phone as quick add's `add` with the text; the web app parses it as the native sheet would. Since #3966 the phone keeps the line in the capture queue of `apple-shortcuts` D1 under the request's id, which becomes the task's id, and a hidden run files it; a server whose web app does not read the queue gets the `add` as before. The watch asks for an answer to each message and falls back to a transfer when the answer is not ok or does not come: a message sent without a reply handler reaches only `session(_:didReceiveMessage:)`, which the phone lacked, so every request sent while the phone was reachable was lost.

### D4. The complication

A WidgetKit extension in the watch app reads the last context the watch kept: the next task's title and time, and today's count; counts only while locked.

## Risks / Trade-offs

- [No watch in the project] → simulator rows on a rented Mac, recorded as such; a real watch before promotion (D8).
- [The phone app is closed and the hidden run is slow] → the watch shows the row done at once and keeps the intent queued; a transfer is delivered when the phone next runs.
