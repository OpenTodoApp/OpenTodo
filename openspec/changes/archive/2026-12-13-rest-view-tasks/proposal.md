## Why

A REST client that shows the app's lists (a desktop companion, GitHub issue #2764) can list saved views but not their tasks: queries are evaluated on each device, so the client would have to reimplement the filter language and would drift from the app. And `docs/api.md` names a project's `position` without saying a client may write it, while the OpenAPI description of `PATCH /api/v1/projects/{id}` showed the agent-token field list without it.

## What Changes

- `GET /api/v1/views/{id}/tasks` answers the tasks a list view matches now, in the view's sort: `{tasks, warnings}`, each task in the shape of `GET /api/v1/tasks`. The server evaluates the query with `internal/filter`, the port routines already use, over the view's workspace, with the app's rules: open tasks unless the query names a state or `show_completed` is on, no tasks of archived projects or graduated habits. Read-only; no op, no new field.
- Refusals: 404 for an unknown or deleted view, 400 for a dashboard or a query that no longer parses, 409 `encryption_enabled` on an end-to-end encrypted account (the query is ciphertext), 403 `token_restricted` for a workspace-limited token.
- Reordering projects: `PATCH /api/v1/projects/{id}` with `position` already works through the collection handler; the docs and the OpenAPI description now say so and how (the midpoint between the new neighbours, among projects with the same parent).

## Capabilities

### New Capabilities

### Modified Capabilities
- `custom-views`: a view's tasks over REST.
- `project-organization`: a project's position written over REST.

## Out of scope

- Grouping (the client groups by `group_by` itself) and dashboards as one call.
- A `workspace:` term on the server: the Go evaluator matches it to nothing and warns, so a view that names a workspace answers no tasks for that term.
- Workspace-limited tokens (a later, reviewed widening; the evaluator reads member names outside the sync reach).
- An agent token writing a project's `position`.

## Impact

- `internal/rules/views.go` (evaluation and sort, reusing the routines' world and filter context), `internal/httpapi/views.go` and the route table; `docs/api.md`, `docs/openapi.json`, `testdata/v1_surface.json`. No op schema change, no dependency (`golang.org/x/text` is already required). Advances no ROADMAP row; it answers issue #2764.
