# A Focus break you can see

## Why

GitHub issue #2129: once a Focus break starts, it is hard to see. On the Focus screen the break looks like a work session (the same large ticking digits) with a small "Short break" line under them, and on any other screen nothing shows it at all: the running entry pill goes with the work stretch's time entry, and a break has no entry. The Focus guide already promises a break that keeps the same screen, quieter, with End the break.

## What Changes

- On the Focus screen a break reads "Break · 4 min" in place of the ticking digits: the minutes left, rounded up, without seconds, so it changes once a minute. "End the break" stays the primary button. The state line under it goes while the break runs (it said the same); a paused break keeps "Paused".
- On every other screen, while a break is under way and no time entry runs, the running entry pill shows it: "Break 4:32", the time left ticking every second. Its body opens the Focus screen and an "End the break" control inside it ends the break as the Focus screen's button does. The icon rail shows the time alone with Go to Focus and End the break in its menu; the phone bar's pill reads "Break 4:32" and opens the Focus screen.
- When the break ends nothing new starts on its own: the break's done state ("Break over", with "Start the next session") follows, as today. "Start the next session automatically" keeps working as before when the break runs out.

No new mandatory environment variable, no new op field, no new route, no new shortcut: the pill reads the device's Focus session, and ending the break writes `focus_run` like the Focus screen's button.

## Out of scope

- Restyling the phone UI's own screens (another change owns them); the shared phone bar's pill only gets the break's text.
- A pill for a paused work session (no entry runs then either).
- Changing the break lengths, the sound or the notification at the end of a break.

ROADMAP.md: none (a fix from an issue).

## Capabilities

### Modified Capabilities

- `focus-mode`: the break on the Focus screen reads in minutes, and the break shows in the running indicator elsewhere.
- `time-tracking`: the running indicator also shows a Focus break when no entry runs.
- `app-shell`: the footer pill takes the account name's place during a Focus break too.
