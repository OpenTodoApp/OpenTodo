# More display options on the Completed view

## Why

GitHub issue #3248 (feedback on Discord): the Completed view's display options offer only Group by (Day or Project) and the projects it is narrowed to, while every other list also lets the person choose what rows show. A weekly or monthly review also wants the week's or the month's completions as one group, not seven days or thirty.

## What Changes

- **Group by** offers Day (the default), Week, Month, Project and None. A week starts on the person's first day of the week; headings read "This week", "Last week", "Week of …", "This month", "Last month", then the month.
- **Order**: Newest (the default) or Oldest first, in every grouping.
- **Show on rows**: the same chips as every list (Date, Project, Labels, Estimate, Assignee, Deadline, Start, Origin, Energy, Notes).
- The options stay on the device, as today; none is synced.

No new op field, no route, no environment variable.

## Out of scope

- Order by a property other than completion (priority, title): the view is a logbook, and paging stays by completion.
- Nest subtasks and a label filter: not asked for; can follow.
- Saved views keep their own query and layout.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `web-app`: the Completed logbook's display options.
