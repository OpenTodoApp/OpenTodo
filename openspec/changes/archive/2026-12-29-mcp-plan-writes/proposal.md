## Why

A user planning yearly goals with an assistant through MCP can read their objectives, calendar frames and slots but not create or change them (#3345), while the same assistant writes tasks, projects, notes, views and routines. The maintainer decided to let assistants write them through MCP only.

## What Changes

- Nine write tools behind the same write gate, limits, audit and undo as every write tool: `create_objective`, `update_objective`, `trash_objective`, `create_frame`, `update_frame`, `trash_frame`, `create_slot`, `update_slot`, `trash_slot`. One item per call.
- The same checks as the REST API: an objective's one-line title and quarter or week, five open per period; a frame's days, times, colour, planning source and dates, 50 live frames; a slot's day, start, length, colour and 20 tasks.
- Putting tasks in a slot dates them to its day, as adding in the app does, and refuses the whole call when a listed task cannot be dated.
- `mcp-server` "Objectives in reads" no longer says that no write tool for objectives is offered.

Out of scope: the in-app assistant (it does not offer these tools), the REST API (an `agent` token keeps its refusal on objective, frame and slot writes), tokens limited to workspaces (`token_restricted`, these are account-wide records), and any new field. Advances the ROADMAP item for agent tools (`agent-tools-complete`). Not breaking: no op field, route, migration or environment variable.

## Capabilities

### Modified Capabilities

- `mcp-server` gains the objective, frame and slot write tools.

## Impact

`internal/agenttools` (three files, nine tools), `internal/assistant` (the tools are left out of the in-app assistant), tool goldens, `docs/mcp.md`, `docs/frames.md`, `docs/slots.md`, `docs/objectives.md`, a changelog fragment. No dependency.
