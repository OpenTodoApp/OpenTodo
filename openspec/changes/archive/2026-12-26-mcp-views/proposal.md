## Why

"Make me a view with my urgent work tasks" fails: no MCP tool reads or writes saved views, and an assistant token is refused on `POST /api/v1/views` (#3283). The views can already be run by any token, so assistants are left explaining a limit instead of helping.

## What Changes

- A read tool `list_views` and two write tools, `create_view` (a list view from a name and a query, with its options) and `update_view` (rename, change the query or options of a list view), behind the same write gate, limits and audit as every write tool.
- The in-app assistant can propose a new view; its review shows the view's name and query.
- The option values views accept move to a small shared package so REST and the tools check the same sets.

Out of scope: dashboards, on-drop column rules, deleting a view, reordering views, and the REST agent routes for views (an `agent` token keeps the 403 on `/api/v1/views`). Advances the ROADMAP item for agent tools (`agent-tools-complete`).

## Capabilities

### Modified Capabilities

- `mcp-server` gains the view tools.

## Impact

`internal/agenttools` (three tools), `internal/viewopts` (new, the option sets), `internal/httpapi/views.go` (uses the shared sets; behaviour unchanged), `internal/assistant` (the in-app assistant does not offer `list_views` and `update_view`), `web/src/lib/assistant.ts` (one review line, translated). No new route, op field, migration, dependency or environment variable.
