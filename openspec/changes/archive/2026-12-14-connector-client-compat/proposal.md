# Proposal

## Why

Two AI clients could not use OpenTodo at all. claude.ai's automatic registration sends standard RFC 7591 metadata (`grant_types`, `response_types`, `token_endpoint_auth_method`) and `POST /oauth/register` refused the unknown fields with 400, so the connector never registered (#2926). Gemini refuses a whole tool list when an enum holds an empty string, and the task and section `flow_mode` schemas listed `""`, so no request worked while OpenTodo was connected (#2908).

## What Changes

- `POST /oauth/register` ignores client metadata it does not use, as RFC 7591 section 2 requires.
- The task `flow_mode` schema lists `parallel` and `sequential`; `""` is still accepted and reads as parallel.
- The section `flow_mode` schema lists `project`, `parallel` and `sequential`; `project` is stored as `""` (follows the project), and `""` is still accepted.
- A test keeps every tool schema free of empty enum values.

No new op field, route, setting or dependency. Not **BREAKING**: every value accepted before is still accepted.

Roadmap: none; fixes of GitHub issues #2926 and #2908.

## Capabilities

### Modified Capabilities

- `mcp-server`: dynamic registration ignores unknown metadata.
- `project-flow`: agent tool schemas carry no empty enum value.

## Impact

- `internal/httpapi/mcp_oauth.go`, `internal/agenttools/write_flow.go`, `internal/agenttools/write_planning.go`, their tests and the tool-list golden files.
