# Proposal

## Why

Someone who connects several AI apps to one OpenTodo server gets a different habit from each: how a task is titled, which label it gets, whether it looks for the same task first. The instructions the server sends when an app connects are fixed, so the person repeats their conventions in every app and keeps them in step by hand ([#4196](https://github.com/OpenTodoApp/OpenTodo/issues/4196)).

## What Changes

- **Instructions for AI apps** on Settings → AI → AI apps: a text of at most 1,000 characters, one per account, empty by default. The server adds it to the instructions it sends to every AI app and agent account of that person when they connect over MCP.
- `GET` and `PUT /api/v1/me/agent-access` carry it as `instructions`.

Not **BREAKING**: one optional field on an existing route, one additive column; no op, environment variable or dependency. Without a text, `initialize` answers exactly as before.

Out of scope: rules the server enforces (a fixed list of labels, checks on titles or dates); a text of the server owner for every account; a text per app, per agent account or per workspace; the in-app assistant, which has its memory.

Roadmap: none (a small ask from users; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mcp-server`: a new requirement "Custom instructions".

## Impact

- `internal/agenttools/access.go` and `internal/store/columns.go` (the column), `internal/mcp` (`initialize`), `internal/httpapi/mcp.go` (the route).
- Web: the AI apps page, `lib/api.ts`, the settings copy, text in every shipped language.
- Docs: assistants, AI settings, API, OpenAPI description, threat model.
