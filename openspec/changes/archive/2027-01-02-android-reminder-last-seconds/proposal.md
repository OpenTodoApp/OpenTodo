# Proposal

## Why

A reminder on Android can fail to show at all while the app is alive in the background, with exact alarms allowed and nothing holding the app back. Every hand-over of the schedule (`native-shells` "Reminders scheduled on the device") cancels each alarm and sets it again, and Android sets no alarm less than five seconds ahead: one set closer goes off five seconds from then (`min_futurity` in `dumpsys alarm`). So:

1. Something syncs in the reminder's last seconds, and the hand-over moves its alarm past its time.
2. Something else syncs before that alarm. The reminder's time has passed, so the web app no longer lists it, and the hand-over cancels the alarm.

Two things bring the two hand-overs about. A phone whose clock runs a second or two behind the server's gets the server's own record that the reminder was delivered just before its own alarm, for every reminder. And on a phone with the right time, another device that edits any task around then does it. On an Android 14 emulator, with an unmodified build and a plain account:

| | Shown |
|---|---|
| Phone's clock about 2 s behind | 1 of 3 |
| Right clock, a task edited elsewhere 2.2 s before and 0.3 s after | 0 of 3 |

## What Changes

- In a reminder's last five seconds the Android app rings it itself at its time, from the process the web app just ran in. The alarm is still set, late, for when Android stops the app before then. It rings once.

Not **BREAKING**. No op, route, setting, environment variable, permission or bridge change.

## Out of scope

- The web app's list: it still leaves out a reminder whose time has passed.
- The iPhone: iOS schedules a notification one second ahead or more, so the same two hand-overs would have to fall within a second, in the visible app, which shows the reminder itself.
- A clock that is wrong by minutes.

ROADMAP item advanced: "Shells that feel native".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: "A reminder rings on time in its last seconds on Android" (ADDED).

## Impact

- **Android:** `Reminders.kt` (`Scheduler.arm`, `AlarmReceiver`). Nothing else: the web app, the server, the bridge contract and iOS are untouched.
