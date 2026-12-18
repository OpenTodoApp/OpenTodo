## Context

On the iPhone, reminders are local notifications the shell schedules from the web app's hand-over (`scheduleReminders`). The server cannot reach a closed iPhone app except through the push relay, whose protocol carries two content-free kinds (`refresh`, `due`) and nothing that names a task, and the server does not send Apple wakes yet. The web app does run on the iPhone without the person: in each background refresh (`BGAppRefreshTask`, about hourly) it syncs and hands over the schedule.

## Decisions

- **D1. The web app decides, the shell removes.** No task semantics in Swift (`mobile/README.md`): the web app knows which tasks are completed, so it names the reminders to withdraw; the shell only matches identifiers. Rejected: a new relay kind carrying ids (the relay's privacy property is that nothing a caller sends reaches Apple, and it needs a relay release and server wiring), and removing every delivered notification the hand-over no longer lists (the hand-over lists only reminders still ahead, so every shown reminder would go).
- **D2. Each withdrawal carries the completion time.** `{id, before}`: the shell removes a delivered `opentodo.reminder.<id>` notification only when iOS shows it as delivered at or before `before`. A repeating task's reminders belong to the series, which stays open; the completion of an occurrence is an occurrence record with `series_id`, so its time is the `before` of the series' reminders, and the next occurrence's notification, shown later, stays. The rule is the server's own: it withdraws only what a completion made out of date.
- **D3. A window of 7 days, at most 500.** Tasks and occurrence records completed in the last 7 days (the server's `withdrawWindow`), not deleted reminders, not location reminders, newest completion first. Handing the same list again removes nothing new, so it needs no state on either side.
- **D4. Handed over with the schedule.** `publishReminders` calls it after `scheduleReminders`, while the device's notifications are on and the account is readable, so it follows every change in the visible app and every background refresh. Latency is the background refresh's: with the app closed, the notification goes at iOS's next refresh, not at once.
- **D5. A ringing urgent alarm stops.** An alarm (AlarmKit) armed for a withdrawn reminder at or before `before` that is ringing is stopped; the hand-over has already cancelled one not yet ringing.
- **D6. A capability of the iPhone app.** `withdraw-reminders` is listed by the visible app and by a background run. Android does not list it (its withdrawal comes by push); a shell that does not list it is never called.

## Data model

None: no op, field or server change. The contract gains two definitions and one capability value, additively.

## Risks

- With the app closed and background refresh off or rare, the notification stays until the app next runs. The relay's `refresh` wake on completion would close that gap later without a protocol change.
- Device clocks: `before` is the completing device's time and the delivery date is the iPhone's; a skew of more than the time between the reminder and the completion keeps the notification, never removes a later one by more than the skew.
