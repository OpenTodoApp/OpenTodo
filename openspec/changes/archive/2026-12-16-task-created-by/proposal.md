# Who created a task

## Why

In a shared project nothing says who added a task. A household's shopping list, chores and meal plan are written by several people, and an app built on the API (OpenTodoFamily) wants to show "Ana added milk" or count who adds chores. The op log knows the author of every op, but it is purged with the Trash, is online-only for clients, and would need a join in the API and exports. `completed_by` (completed-date-filters D5) answered the same question for completions with a plain task field; creation needs its twin.

## What Changes

- **`created_by` on tasks.** An additive, nullable task field: the account id of whoever created the task, or null when unknown. Not content, so plaintext on encrypted accounts like `completed_by`.
- **Written once, at creation.** The app writes it in the batch that creates a task (`mutateMany`, so the web app and the iOS and Android apps, which run the same engine). Server-side creations (REST, assistant tools, CalDAV, email to task, automation rules, calendar sync, agent accounts) get it from `ApplyStrict`, as `completed_by` does. The sync path stores device batches as sent.
- **Never changes.** The server refuses a `created_by` op that would change a stored value, or give one to a task the scope already holds without one (reason `created_by_set`), unless the batch also writes the task's `created_at` (a creation, or a copy into another sharing scope). REST answers `400 invalid_input` for a create that names anyone but the caller and for a PATCH that names anything but the stored value.
- **Records and pieces keep the series' creator.** An occurrence record (complete, skip, edit one occurrence, Away) and a split piece copy the series' `created_by`, null included, on the server and in the app; the occurrence and split routes refuse it in their changes.
- **Returned wherever tasks are.** REST task JSON (`GET /api/v1/tasks`, `GET /api/v1/tasks/{id}`, write responses), the export, `ot` (`internal/cli/schema/task.json`) and the assistant tools' task view (`list_tasks`, `get_task`, `search_tasks`).

Out of scope:
- Showing the creator in OpenTodo's own interface (a chip, a filter term `created by:@name`): the field lands first; reading it is a later change. History already shows "Created by …" from the op log, and hides the field.
- Back-filling existing tasks: they read null. The earliest `created_at` op's author could fill them in, but the log is purged with the Trash, so a back-fill would be partial and is not worth a migration.
- Imports and the Markdown vault (`internal/vault`, the Obsidian plugin) leave it null: an import may hold other people's tasks, and the vault engine's vectors are shared with the plugin.

ROADMAP: a follow-up to `project-sharing` and the household changes of 0.21 "Horizons and home" (`chore-rotation`, `reusable-lists`): it lets an app built on the API tell household members' additions apart.

Nothing here is **BREAKING**: one additive task field in the op log (an older client ignores it and its creations leave it unset), no environment variable, no dependency.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-management`: a task records who created it (`created_by`).
- `http-api`: task JSON carries `created_by`; writes cannot set or change it.

## Impact

- `internal/sync`: schema field, `StampCreatedBy` in `ApplyStrict`, `checkCreatedBy` in the resolver, records and pieces copy it (`recordFields`).
- `internal/httpapi`: `createdByOK` on create and PATCH, the refusal reason, `occurrenceFixed` and `splitFixed`, agent-token creates accept `created_by: null`.
- `internal/agenttools`: `created_by` in the task view.
- `web/src/lib`: `withCreatedBy` in `mutateMany`, `recordFields`, cross-scope copies, History hides the field; generated `opSchema.ts`.
- Docs: `docs/sync.md`, `docs/api.md`, `docs/mcp.md`, `docs/openapi.json`; `ot` schema.
