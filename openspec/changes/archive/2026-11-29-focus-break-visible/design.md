# Design: focus-break-visible

## D1. The break on the Focus screen

The stage keeps its order and its tone (the dimmed title, the sunken page). In place of the large digits a break shows one line, "Break · 4 min", at the title's type step in the strong text colour, with tabular figures and balanced wrapping so a long translation wraps at 360 px instead of scrolling. The minutes are the time left rounded up, so a 5 minute break reads "Break · 5 min" until 4:00 is left and never reads "0 min" while it runs. It changes once a minute, so unlike the ticking digits it is not hidden from assistive technology; the polite announcements of "Accessible timer" are unchanged. The state line ("Short break", "Long break") is dropped while the break runs, since the line above says the same; a paused break keeps "Paused" under it. The controls are unchanged: End the break is the primary button of a running break, Resume of a paused one.

## D2. The break in the running indicator

`useBreakShown(running, route)` (in `TrackingIndicator.tsx`) returns the device's Focus row when its phase is `break`, no entry runs and the route (the footer's own `route` prop) is not `focus` (the screen shows the break itself, and a ticking pill beside it would undo the calm). A running entry keeps its own pill, as before, so a task tracked with `y` during the break is still the one shown.

- From 768 px the sidebar footer gives the pill the account name's place, as for a running entry. Its body reads "Break 4:32" (`clockText` of `remaining`) and navigates to `/focus`; "End the break" inside it, with the Stop icon of the entry pill, calls `breakSession(prefs)`, the same call as the screen's button and the `b` key. The break's done state follows; nothing is started (`takeBreak` from a break writes `done`).
- The icon rail shows the time alone; its menu offers Go to Focus and End the break.
- Below 768 px the bar's pill keeps its classes and icon, reads "Break 4:32" and goes to `/focus`, which holds End the break. The phone UI's own screens are not touched.

Only the pill re-renders each second (`useFocusClock` while the break runs); the footer reads the row live, without a clock. Accessible names change at most once a minute: "Go to Focus: Break · 5 min" (with "· Paused" for a paused break) for the body and the bar's pill, "Focus" for the rail's menu button, "End the break" for the control; the seconds are only in the hidden visible text. A paused break reads "Break paused 4:32" and holds still. `breakMinutes` lives in `lib/focus/timer` (at least 1 while the break is on), so the shell does not load the Focus screen's parts. The ticks are not a live region; "Tracking stopped" is still announced once when the work stretch's entry stops.

Data model: none. Ending the break writes `focus_run` through `mutate()` like every session change, offline included, and converges by last-writer-wins on the field; a break started or ended on another device shows or removes the pill after sync. Bundle: no dependency; `useFocusTimer` and `lib/focus/session` are already in the shell's chunk (the break reminder). Interface budget: no new chrome (the pill takes an existing place), no new shortcut, no new scroll region.
