## Why

Close the day keeps the rule that personal views leave out tasks assigned to others (#2127), but the Done step's untick (close-the-day-wizard D4) added a path around it: a task assigned to Sam that the viewer completed today is listed on the Done step, and unticking it put it on What moves, where the viewer could move it to tomorrow, although Today does not list it.

## What Changes

- A task unticked on the Done step that is assigned to an account other than the viewer is not listed on What moves and stays as it is when the day is closed. Its row stays on the Done step, so ticking it again completes it, as for any unticked task.

Out of scope: which completed tasks the Done step lists (Statistics' rule, by who completed them, is unchanged), the Today list and its "Show tasks assigned to others" option, the phone layout's own screens. Advances no ROADMAP item; a fix to the review.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `weekly-review`: "How the day went" says an unticked task assigned to someone else stays off What moves.

## Impact

- `web/src/app/review/CloseDay.tsx`: the reopened rows leave out tasks assigned to someone else.
- No op, field or sync change; nothing is written for such a task.
