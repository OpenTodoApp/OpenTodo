## Context

Routines evaluate filter queries on the server (`internal/filter`, OpenSpec `routines-engine`), building a `filter.Context` from the user's world (`internal/rules`: tasks, projects, labels, sections, fields, tracked time, members, the logical today from the reported time-zone offset and day start). The web app's `runView` evaluates a view: `compileView` (query, `show_completed`, archived projects and graduated habits out), then `viewComparator`.

## Decisions

**D1. Evaluate with the routines' world, not a second context builder.** `rules.ViewTasks` loads the world as a routine does and reuses `runState.filterContext`, so a term means the same in a Find tasks step and in a view. It takes the database and sync service rather than the engine, because the engine is nil on a demo and in most test servers; a read needs none of its state. Alternative rejected: building the context in `internal/httpapi` (a third copy of the same rules).

**D2. The view's workspace.** The app evaluates a view inside its workspace; the server narrows the world to `workspace_id`, the default workspace when it is null, and the whole account when the user has no workspaces.

**D3. The sort is ported, grouping is not.** `sort_by` `due`, `priority`, `position` (the view's `manual_order`, then position), `created`, `title` (case- and accent-insensitive collation), `deadline`, `urgency` (`internal/urgency`, the score `list_tasks` uses) and `field:<id>` (values of the same-named fields of the task's project or of the workspace, numbers before dates before text, missing last), each with the app's ties (due, priority, position, id). Grouping is presentation and needs the client's names and headings, so the client groups the ordered list itself.

**D4. Refusals.** An encrypted account's query is ciphertext: 409 `encryption_enabled`, as other server-side reads of content. A dashboard has no query: 400 `invalid_input`. A query that no longer parses (written through sync by a newer client): 400 with the parser's message. A workspace-limited token: refused by policy (`token_restricted`), because the evaluator reads project members' names outside the token's reach; widening it is a separate reviewed decision (TestWorkspaceReachRoutes).

**D5. Project position needs no new code.** `position` is in the project op schema and the collection PATCH writes it like any field; only the docs (and so the OpenAPI description, generated from them) lacked it. A test pins it.

## Data model

None: no op field, no table. The route is read-only.

## Size

No new dependency; `golang.org/x/text/collate` is already in go.mod.
