## Context

`publishReminders` hands a shell that lists `withdraw-reminders` the reminders of completed tasks, `[{id, before}]`, after every schedule. Only the iPhone app listed it (`ios-withdraw-reminders` D6), because Android's withdrawal comes by push. That push needs a UnifiedPush app, which is optional.

## Decisions

- **D1. The iPhone's hand-over, not a second way.** The web app decides which tasks are completed and the shell matches ids, so no task semantics enter Kotlin. Rejected: closing every shown reminder the new schedule no longer lists (it lists only reminders still ahead, so every shown one would go).
- **D2. Compared by the firing time.** A notification goes when its reminder fired at or before the completion. Android keeps that time in the notification (`when`), and an inexact alarm that shows late does not move it; the time it was posted would keep a notification whose task was completed between the two.
- **D3. In both runs.** The visible app and the hidden run list the capability, so a completion made elsewhere closes the notification at the next refresh.
- **D4. The push stays.** With UnifiedPush it closes the notification at once, and location reminders too. Both ways close the same notification; the second finds nothing.

- **D5. `before` is not the completion alone.** A phone that had not synced fires the reminder of a task completed elsewhere, so the firing is later than the completion and the notification stayed for good. A completed task has no reminder left to keep: `before` is now. A series goes on, so there it is the completion, or up to a minute before the firing its reminder stands on now, whichever is later: completing an occurrence moves `fire_at` to the next one, and repeats of a reminder fire after it. The web app decides, the shells compare as before.
- **D6. A sync every 15 minutes while a reminder shows.** The hourly refresh is an ordinary job, which Android holds back for hours while the phone sleeps, and that is when a reminder lingers. The refresh after a reminder is now expedited, which Android also runs in Doze, and an alarm repeats it every 15 minutes until none shows, or 12 hours after the last one fired. Not with UnifiedPush, whose withdrawal closes it at once. Rejected: a shorter hourly refresh for everyone, which costs battery with nothing to close. On Android 11 and earlier an expedited run shows the silent "Syncing" notification a widget's tick already shows.

## Risks

- With the app closed and no UnifiedPush, the notification stays for up to about 15 minutes, longer where Android restricts the app or has used up its expedited runs.
- A reminder left unanswered costs up to 48 short background runs.
