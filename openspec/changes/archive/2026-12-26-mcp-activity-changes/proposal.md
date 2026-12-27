## Why

An assistant over MCP cannot ask "what changed since yesterday?" without reading every task and note and comparing them itself (#3561). The activity log already answers that question over REST (`GET /api/v1/workspaces/{id}/activity`), but MCP does not expose it.

## What Changes

- A read tool `list_activity`: the events of the activity log across the user's workspaces or one, newest first, with `since`/`until`, project, kind and author filters and cursor paging. Each event names its kind, author, task and project, and the changed fields with old and new values inside `untrusted_text`.
- The feed page computation moves from the REST layer to `internal/sync` so the routes and the tool share it unchanged.

Out of scope: standalone notes (the activity log does not derive events for them), a `get_activity_event` tool, comment bodies in events (`get_task` reads them), and tokens limited to workspaces (the tool answers `token_restricted`, like every tool not yet reviewed for them). Advances the ROADMAP item for agent tools (`agent-tools-complete`).

## Capabilities

### Modified Capabilities

- `mcp-server` gains the `list_activity` read tool.

## Impact

`internal/agenttools` (new tool), `internal/sync` (shared feed page, a reader over every workspace), `internal/httpapi` (the activity routes call the shared code; behaviour unchanged). No new route, op field, migration, dependency or environment variable.
