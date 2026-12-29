# Tasks without a date, at the top or at the bottom

## Why

GitHub issue #3264: when a list is ordered or grouped by due date, tasks without a date always come last. People who keep undated tasks as their "do any time" pile want them first, above the dated ones, without giving up the date order.

## What Changes

- Display options → More options gets **No date**: "At the bottom" (default) or "At the top", on project pages, label pages, the Inbox and saved views.
- With "At the top", under an order by due date, deadline or a date field the tasks without that date come first in either direction, and under Group by due date or deadline the "No date" group comes first.
- Stored like the other display options: `undated` on `project_prefs`, `label` and `view` ("first" or empty) and `inbox_undated` on `user_prefs`. New op fields, additive; the views API accepts `undated` with the values "", "first" and "last".

No route, no environment variable. Today and Upcoming keep their own day order.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### New Capabilities

### Modified Capabilities

- `list-display-options`: No date first or last on project, label and Inbox pages.
- `custom-views`: the same option on saved views.
