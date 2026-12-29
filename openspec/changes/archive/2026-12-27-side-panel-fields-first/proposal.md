## Why

People who open tasks in the side panel found the task's facts (project, date, deadline, priority, labels, assignee) squeezed into an 11 rem column beside the notes, cut with ellipses, while the notes took most of the panel (GitHub issue #3765). The facts are what they read first. The two columns came in when the docked panel's body reached 30 rem, which is the panel's usual width on any desktop screen, so almost nobody got the earlier "facts above the notes" layout any more.

## What Changes

- The docked panel shows the facet lines first, at its full width, with a hairline under them, then the subtasks, the attachments and the notes, as before 1.29.
- Only a panel the user widened to 48 rem or more puts the facts in a column on its right, now two fifths of the panel and at least 16 rem instead of a fixed 11 rem, so its lines no longer cut.

Out of scope: the task page and the dialog's own layout rules, the phone, the panel's widths and handle. No new setting. Advances no ROADMAP.md item; answers #3765 and supersedes the 11 rem column of #3764.

## Capabilities

### New Capabilities

### Modified Capabilities
- `web-app`: "Task panel layout": facts above the rest in the docked panel until its body is 48 rem wide, then a proportional column.

## Impact

`web/src/index.css` (the `task-panel` container queries), a comment in `web/src/app/task-detail/TaskDetail.tsx`, the visual baselines of stories with a docked panel. No data, op, API, dependency or setting changes.
