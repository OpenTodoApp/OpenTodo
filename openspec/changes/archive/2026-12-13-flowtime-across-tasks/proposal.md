# Flowtime across tasks

## Why

In Flowtime, moving to the next task ended the session: the count started again from 0:00 and the break was sized by the last task's work only, so a change of task broke the flow (GitHub issue #2130, its second request). The first request, the break ratio, shipped as `flowtime-break-ratio`.

## What Changes

- In Flowtime, while a work session runs or is paused, Next task, Change task, Start focus on another task and completing the task with a next one in today's focus move the session to that task: the count goes on from the same start, and the break, the break reminder and the done state count the whole session.
- Time entries stay per task: the old task's entry ends at the switch and the new task's starts at the same moment, as a pause and a resume split a stretch. No new field; the shared session record (`user_prefs.focus_run`) already carries the task.
- Completing the last task, Done, a break, and Pomodoro and Countdown behave as before.

Not **BREAKING**: no schema change. Flowtime users see the count go on where it started again.

ROADMAP: not on the roadmap; GitHub issue #2130.

## Capabilities

### Modified Capabilities

- `focus-mode`: ADDED "Flowtime session across tasks"; MODIFIED "Session controls" (Enter in Flowtime with a next task).
