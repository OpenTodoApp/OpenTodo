## Why

GitHub issue #2784 asks to see tasks by assignee. A shared project's board already has columns per person (board-by-assignee); its proposal left Group by Assignee on Today and saved views as the follow-up. A family or team that shares projects wants one view of who does what across projects, and Today split between their own tasks and the unassigned ones.

## What Changes

- **Group by** › **Assignee** in a saved view's and the New view page's display panel (list and board) and in Today's: **You** first, then each other person by name, **Other** for someone no longer in a shared project, **Unassigned** last. Each task once.
- Offered only when another person shares a project with you, or while the view or Today is grouped by it.
- Stored as a view's `group_by` `assignee` (`/api/v1/views` accepts it) and as Today's `today_group_by` `assignee`.
- A drag between assignee groups changes only the task's place in the view's or the day's own order, never its assignee, as with Label or Workspace.

Out of scope: Upcoming (it has no Group by), label pages and the Inbox; reassigning by dropping between groups (a project's board does that by its Assignee columns); a keyboard sequence for Assignee.

## Capabilities

### New Capabilities

### Modified Capabilities
- `custom-views`: Group by assignee.
- `builtin-view-options`: Today grouped by assignee.

## Impact

Web: `lib/types.ts` (`GroupBy`), `lib/views.ts` (`groupTasks`, `viewGroupOptions`, `otherPeople`), `lib/listDisplay.ts` (Today's choices), `lib/listGroups.ts` (Today's chosen groups), the list model and display hook, the display panel's label, `SavedViewView`, `FilterView`. Server: `internal/httpapi/views.go` accepts the value. No op schema change: `group_by` and `today_group_by` are plain strings, and an older client reads `assignee` as its default without rewriting it. Names come from the local membership cache; nothing new is sent.
