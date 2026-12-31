# Design

## D1. Background actions that need an unlocked phone

The three actions of the reminder category lose `.foreground` and get `.authenticationRequired`. iOS then calls the notification delegate's `didReceive` in the background, launching the app if it is not running, and keeps it alive while the async delegate method runs (plus a UIKit background task, as for a widget tick). `authenticationRequired` makes iOS unlock the phone first: no one holding a locked phone changes tasks, and the app's web storage (IndexedDB, which has the default protection, readable after the first unlock) can always be read by the run.

Rejected: no authentication, like Reminders' "Mark as Completed". It would let anyone with the phone complete or snooze, and before the first unlock after a restart the run could not read the web app's storage.

## D2. The same address, in a hidden run

The response builds the address the visible app already received, `/?reminder=<id>&action=<done|snooze|dismiss>&at=<firing ms>` (fixture `actions.json`, now including the case with `at`; `at` comes from the notification's `userInfo`, written when it is scheduled), and runs `HiddenRun` at it, as `WidgetCompletions.applyNow` does for ticks: a run already going is waited for (up to its budget), never replaced. The web app's `startBackgroundRun` waits until the action is applied and synced (or cannot sync), then says `backgroundDone({failed: true})` when it was not stored, `backgroundDone()` otherwise.

When the app is active (a banner while the person uses the app), the action goes to the visible app as before (`AppModel.show(reminder:)`): it is right there, and a second web view is not needed.

## D3. A queue that ends

`NotificationActions` keeps the addresses in the App Group (`notification-actions.json`, at most 50, written readable after first unlock, out of backups), each with the number of runs that did not store it. An entry leaves the queue only when a run says it was stored (`backgroundDone` heard without `failed`). The queue goes with: the response itself, the app becoming active, and the hourly background refresh when it has no widget ticks to carry. A run that is not heard at all (budget passed, page failed, an older web app that never calls `backgroundDone`) counts as not stored: every action is safe to repeat (Done carries `at`; Snooze and Dismiss are writes of the same values). After five such runs the entry is handed to the visible app on the next opening (`pendingPath`), the behaviour before this change, which applies it after its first sync or shows the unlock screen of a locked encrypted account. Changing server clears the queue.

## D4. The bridge passes the result

The iOS bridge script called `backgroundDone` without its argument. It now passes it (`String(json)` when given), `BridgeHost` reads `failed` from it, and `HiddenRun` keeps what the last run's web app said (`heard`, `failed`). Older runs and other callers ignore it.

## Data model

None: no op, field or route. No dependency; no effect on image size.
