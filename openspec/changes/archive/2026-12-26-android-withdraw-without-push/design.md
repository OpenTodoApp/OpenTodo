## Context

`publishReminders` hands a shell that lists `withdraw-reminders` the reminders of completed tasks, `[{id, before}]`, after every schedule. Only the iPhone app listed it (`ios-withdraw-reminders` D6), because Android's withdrawal comes by push. That push needs a UnifiedPush app, which is optional.

## Decisions

- **D1. The iPhone's hand-over, not a second way.** The web app decides which tasks are completed and the shell matches ids, so no task semantics enter Kotlin. Rejected: closing every shown reminder the new schedule no longer lists (it lists only reminders still ahead, so every shown one would go).
- **D2. Compared by the firing time.** A notification goes when its reminder fired at or before the completion. Android keeps that time in the notification (`when`), and an inexact alarm that shows late does not move it; the time it was posted would keep a notification whose task was completed between the two.
- **D3. In both runs.** The visible app and the hidden run list the capability, so a completion made elsewhere closes the notification at the next refresh.
- **D4. The push stays.** With UnifiedPush it closes the notification at once, and location reminders too. Both ways close the same notification; the second finds nothing.

## Risks

- With the app closed and no UnifiedPush, the notification stays until the next background refresh, about hourly.
- A task completed elsewhere before its reminder fires, on a phone that has not synced yet, still shows the reminder, and that notification stays: it fired after the completion.
