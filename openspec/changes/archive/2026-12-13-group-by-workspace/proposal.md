## Why

A filter or saved view with a `workspace:` term lists tasks of several workspaces (v1.16.0), but nothing on screen says which workspace a task is in or keeps them apart. GitHub issue #2619 asks for a Workspace grouping and a Workspace chip under Show on rows; the filter half already shipped.

## What Changes

- **Group by** › **Workspace** in a saved view's and the New view page's display panel, list and board: one group (or column) per workspace, headed with its name, in the workspaces' order.
- Offered only with more than one workspace, or while a view is grouped by it.
- Stored as the view's `group_by` `workspace`; `/api/v1/views` accepts it.

Out of scope (a later slice of #2619): a Workspace chip under Show on rows, which needs a decision on its default (Show on rows hides by exception, so a new property would appear on every row of every view). Group by Workspace on Today, label pages and the Inbox (one workspace each). Drops between workspace groups move nothing but the task's place in the view's own order. Advances the ROADMAP's workspaces work.

## Capabilities

### New Capabilities

### Modified Capabilities
- `custom-views`: Group by Workspace.

## Impact

Web: `lib/types.ts` (`GroupBy`), `lib/views.ts` (`groupTasks`, `viewGroupOptions`), the display panel's label, `SavedViewView`, `FilterView`, `ViewToolbar`. Server: `internal/httpapi/views.go` accepts the value. No new op field: `group_by` is a plain string, and an older client reads `workspace` as the default (project) without rewriting it.
