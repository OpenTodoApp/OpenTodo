# Proposal

## Why

Rename a task from "Title 1" to "Title 2" to "Title 3", and every entry about it in Updates reads "Title 3" ([#3250](https://github.com/OpenTodoApp/OpenTodo/issues/3250)). An entry should name the task as it was called when the entry happened, otherwise the history reads as if every change happened to today's task. The history is not lost: title edits are ordinary operations, and the activity rule already derives each rename with its old and new value. The views discard it by labelling every entry with the task's current title.

## What Changes

- **An entry names the task as it was then.** Every activity event about a task carries the title the task had at the event's time, worked out from the task's title operations: a rename names the title it gave, any other event the last title set at or before it. Nothing new is stored, so existing entries are corrected too, wherever their history is still on the server or the device.
- **The activity routes return it.** `GET /api/v1/tasks/{id}/activity`, `GET /api/v1/projects/{id}/activity`, `GET /api/v1/activity` and `GET /api/v1/workspaces/{id}/activity` gain an optional response field `taskTitleThen`, read only from scopes the caller can read and left out when the title at the time is unknown. `taskTitle` keeps its meaning, the current title.
- **The project-wide activity lists show it.** Updates, a project's Activity, a workspace's Activity and the assistant's activity block label each entry with the title at the time, and fall back to the current title, as today, when it is unknown. Offline, the device works it out from the title operations it holds.

Not **BREAKING**: no op field, entity, migration, setting, mandatory environment variable or dependency. A new optional response field is allowed in 1.x ([stability](../../../docs/stability.md)); clients that do not know it ignore it.

Out of scope: task lists, search, notifications and a task's Version history, which keep the current title; the task's own Activity tab, whose entries need no task name; the MCP tool `list_activity`, which keeps labelling with the current title (a possible follow-up, open question 3 in the design); changing event ids, grouping, cursors or unread counts.

Roadmap: none (a fix from an issue; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activity-log`: a new requirement "Task title at the time of an event" (the rule, offline behaviour, convergence and scope isolation) and a new requirement "Title at the time on the activity routes".
- `activity-feed`: a new requirement "Entries name the task as it was then", for what Updates and the other project-wide activity lists show.

## Impact

- Server: `internal/activity` (the rule as a pure function), `internal/sync/activity.go` (a batched read of title operations for a page's tasks, limited to the caller's scopes), `internal/httpapi/comments.go` (`apiEvent.TaskTitleThen`, filled in `labelEvents`, which all four routes use).
- Web: `web/src/lib/activityTitles.ts` (the same rule, and attaching it to local events, loaded only by the activity lists), `web/src/lib/types.ts` (`ActivityEvent.taskTitleThen`), `web/src/lib/e2ee.ts` (decrypted like `taskTitle`), the hooks behind the four views, and `FeedView.tsx`, `ProjectActivity.tsx`, `WorkspaceActivity.tsx`, `assistant/blocks/ActivityBlock.tsx`.
- Shared contract: a `titles` list of cases in `internal/activity/testdata/activity_fixture.json`, run by both test suites; its row in `docs/contracts.md`.
- Docs: `docs/api.md`, `docs/openapi.json`, `docs/sync.md`, `docs/comments-and-activity.md`, `docs/workspace-activity.md`; the v1 surface snapshot grows by one field.
- No change to the op schema, the database, the bundle's first load or the server's dependencies.
