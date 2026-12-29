# Proposal

## Why

On iPhone, Done, Snooze 10 min and Dismiss on a reminder notification always open the app (a user's ask, 2026-12-28). The action is applied without another tap, but the app comes to the front every time, while Apple's Reminders and the OpenTodo Android app act from the notification without opening anything. The actions are `.foreground` because the web app owns every op (ios-shell D3). Since then the iPhone app learned to run the web app in the background for a widget's tick (widget-tick-now) and for Siri, and the web app already applies a notification action in a background run and says whether it stored it (#2183, used by Android).

## What Changes

- **The buttons act without opening the app.** Done, Snooze 10 min and Dismiss become background actions: iOS starts the app in the background (or uses it where it already runs) and the app hands the action to a hidden run of the web app at the same address as before. The notification goes away and nothing comes to the front.
- **The phone must be unlocked for them** (`authenticationRequired`): on the Lock Screen iOS asks for Face ID, Touch ID or the passcode first, as for any action that changes data. It also guarantees the app's storage is readable in the background.
- **Never lost.** The action is kept on the phone until the web app says it stored it. One that was not stored (no answer within the run's time, a page that did not load, the web app saying it failed) is run again with the next background refresh or when the app is opened; after five runs that did not store it, the next opening of the app hands it to the visible app, which is what every action did before this change.
- **Done names the firing it answers** (`at`, as on Android), so a Done on a repeating task that another device already answered does not complete the next occurrence.
- While the app is in front, an action goes to the visible app as before.

No op, route, field or variable is added; the reminder action addresses and `backgroundDone` are the ones in use (the iOS bridge now passes `backgroundDone`'s result, as the Android bridge does). Nothing is **BREAKING**.

Out of scope: the AlarmKit alarm's Snooze (it keeps opening the app), Android (already in the background), a message when an action is retried. ROADMAP: native apps polish, no row changes.

## Capabilities

### Modified Capabilities

- `native-shells`: "Done from a reminder notification" acts in the background on iPhone.

## Impact

- iOS: `Reminders.registerCategory` (action options), `Notifications` (the queue `NotificationActions`, the response), `HiddenRun` (what the web app said), `Bridge`/`BridgeHost` (`backgroundDone`'s result), `BackgroundRefresh` and `AppDelegate` (the queue goes with the next run), `AppModel` (the address with `at`), `forgetServer` clears the queue.
- Docs: `docs/ios-app.md`, `mobile/README.md`, changelog fragment. `SECURITY.md` unchanged: no new request, the hidden run is the one the app already makes, and the actions now need the phone unlocked.
