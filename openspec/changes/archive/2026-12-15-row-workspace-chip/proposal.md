# Workspace on rows

## Why

GitHub issue #2619: a view whose query spans workspaces can group and filter by workspace, but its rows cannot say which workspace a task belongs to without grouping by it.

## What Changes

- A list view's and the New view page's "Show on rows" offers a Workspace toggle when the user has more than one workspace. It is off by default, for existing and new views alike; turned on, each row and card of the view shows the task's workspace name with its mark.
- Show on rows hides by exception, so the Workspace property is stored the other way round: `hidden_props` holds `+workspace` while it is shown. Builds that do not know it ignore it, as any unknown property.

No new op field, route or environment variable.

## Out of scope

- Workspace on the rows of projects, labels, Today, Upcoming and the Inbox (one workspace's tasks; All workspaces already marks the project).
- The phone's own lists.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `custom-views`: Show on rows gains an opt-in Workspace property.
