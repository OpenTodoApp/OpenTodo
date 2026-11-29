## Why

A walk through the phone UI at 390 px with the demo data found eight places that say the same thing twice, crowd a line or leave the person guessing. None needs a new feature. Each one removes something or makes it clearer, in the same spirit as phone-calm.

- Today with one open task shows it three times: the briefing, the Up next card and the row.
- Once Today is done, "All done for today. Tomorrow starts with…" is followed by an empty state that says "Nothing due today" and offers Open Upcoming.
- Upcoming's briefing ends with "Every day still has room" and a sentence about tomorrow, right above the week strip and the Tomorrow group, which already show both.
- On a Sunday the date sheet offers This weekend (today) next to Today, and Next week (Monday) next to Tomorrow.
- On a phone the subtasks head squeezes "Subtasks", the count, the One at a time switch, a bar and a percentage into one line, so the count wraps over three lines.
- The task menu repeats the task's place on both Next task and Previous task, and offers Attach and Add a link, which the Attach chip already holds.
- A project's line under its title reads "18% done · 3 · owner": the 3 has no name.
- A swipe gives no feedback at the point where letting go completes or schedules the task.

## What Changes

- Today on a phone: no Up next card while Today lists only one open task, and no empty state under a briefing that already says the day is done or clear.
- Upcoming on a phone: the briefing keeps its first sentence and what stands out, and leaves out "Every day still has room" and the tomorrow sentence.
- The phone's date sheet and the quick add's date chips leave out a quick choice that falls on the same day as one before it.
- The subtasks head on a phone: the name and the count on one line, with no bar and no percentage.
- The phone task menu: the task's place shows once, under Next task, and Attach and Add a link are left to the Attach chip.
- A project's line on a phone names its members ("3 members") and leaves out the person's own role. A viewer still sees Read-only.
- A row swipe ticks once, where haptics are on, when it reaches the point where letting go acts.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `phone-ui`: The task page's bar (the place is shown once, Attach is left to its chip). New requirements: A quieter Today and Upcoming on a phone; Phone details that say a thing once.

## Impact

- Web only: `web/src/phone/` (PhoneList, TodayGlance, TaskDateSheet), `web/src/app/` (Briefing, ListHeader, Subtasks, TaskActionsMenu, ProjectHeader, RowSwipe, quickadd/SheetBar).
- No new strings: "{n, plural, one {# member} other {# members}}" already exists in every catalogue.
- No op, no server change, no env var, no dependency.
