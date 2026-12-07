# Show on rows on list pages

## Why

Saved views let a person choose which properties their rows show, but projects, labels, Today, Upcoming and the Inbox did not, so a detailed row there always carried every property (GitHub issue #2263).

## What Changes

- The display panel of a project (List layout), a label, Today, Upcoming and the Inbox offers **Show on rows**: one toggle per row property (date, project, labels, estimate, assignee, deadline, start, origin, energy), all shown by default. A hidden property leaves the page's rows; the task page still shows it.
- Stored as synced, additive string lists: `project_prefs.hidden_props` and `label.hidden_props` (personal, like their row layout), and `user_prefs.today_hidden_props`, `upcoming_hidden_props`, `inbox_hidden_props`. A property this build does not know is ignored and kept. Reset on a built-in view clears it.

Not **BREAKING**: additive fields.

ROADMAP: not on the roadmap; GitHub issue #2263.

## Capabilities

### Modified Capabilities

- `list-display-options`: MODIFIED "Display options on project and label pages" (Show on rows).
- `builtin-view-options`: MODIFIED "Display options on Today, Upcoming and the Inbox" (Show on rows).
