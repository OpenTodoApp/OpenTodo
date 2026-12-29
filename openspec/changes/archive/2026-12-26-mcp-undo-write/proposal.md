## Why

When an assistant moves twenty tasks to the wrong project and the user says "undo that", the assistant has to rebuild the previous state by hand, without knowing each task's earlier values or whether someone changed them since (#3506). The app's Undo does this for the person; assistants have nothing like it.

## What Changes

- Every write call of an `agent` token that changed something answers a `write_id`.
- A write tool `undo_write(write_id, confirm)`: without `confirm` it previews what would be restored; with it, it restores each field the call set to its value before the call, moves what the call created to the Trash, and leaves alone (and reports) any field changed again since. The undo is itself a write with its own `write_id`.

Out of scope: grouping several calls into one undo, undoing another token's writes or writes older than 7 days, undoing a note's collaborative text, `run_routine` runs (they write as the routine), REST agent writes and the in-app assistant (which has the app's Undo). Advances the ROADMAP item for agent tools (`agent-tools-complete`).

## Capabilities

### Modified Capabilities

- `mcp-server` gains `write_id` on write results and the `undo_write` tool.

## Impact

`internal/agenttools` (the tool, the write id on results), `internal/sync` (two read-only op-log queries), `internal/assistant` (not offered in the app). No new route, op field, migration, dependency or environment variable.
