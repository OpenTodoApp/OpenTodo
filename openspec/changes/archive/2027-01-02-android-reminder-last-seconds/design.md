# Design

## Context

`Scheduler.replace` runs on every hand-over: it cancels the stored alarms, stores the new list and arms it. `AlarmReceiver` shows a reminder only while the stored schedule lists it, which is how a reminder completed or moved in time stays silent. The web app hands the schedule over half a second after any change in its local store and lists what is still ahead.

## Decisions

### D1: The app rings a reminder itself in its last five seconds

`Scheduler.arm` also posts a reminder less than five seconds ahead to the main thread for its time. There it goes the alarm's way: looked up in the stored schedule, shown, then the refresh, and the late alarm is cancelled. A reminder that left the schedule, moved or already showed does nothing (`wasShown`, by the minute, is the rule a push and an alarm already share). Hand-overs arrive on the same thread, so one that comes after the reminder's time finds it shown.

The process is alive, since the web app in it just called. If Android stops or freezes it within those seconds, the alarm shows the reminder at most five seconds late, as before.

Considered instead:

- **Leave an unchanged alarm alone in its last seconds.** Correct when the alarm is there, but the app cannot ask Android whether it is: a force stop or a withdrawn exact-alarm permission removes it. It would also leave out a reminder first handed over in its last seconds, which the next hand-over drops the same way.
- **Keep a passed reminder that has not shown when the new list lacks it.** The shell cannot tell why it is missing: its time passed, its task was completed, the account was locked or signed out.
- **Have the web app list a reminder for a minute after its time.** A repeating reminder then hides its next firing, since the schedule holds one per reminder, and shells already installed would ring and refresh again and again for that minute.

## Data model

None. No dependency, no image size or server memory.

## Risks

- The reminder shows from a posted callback instead of a broadcast. A notification needs neither, and an urgent reminder's full-screen alarm is the notification's own intent, which Android starts.
