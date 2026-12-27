## ADDED Requirements

### Requirement: Undo one assistant write

Every write tool result of an `agent` token whose call stored at least one change SHALL carry a `write_id`. Behind the write permission gate the MCP server SHALL offer `undo_write` with a required `write_id` and `confirm` (default false). Without `confirm` it SHALL write nothing and return, for each field the call set, the current value, the value it would restore and a status: `restore`, `trash` (an entity the call created, which goes to the Trash unless anyone changed it since or, for a project, it holds tasks), `changed_since` (the field was written again after the call, by anyone, and keeps its value) or `not_undoable` (a note's collaborative text). With `confirm` it SHALL apply the restores as one write through the op log as the user with device `agent:<token-id>` and the current time, under the same gate, limits, roles and audit as every write tool, and return its own `write_id`. Only writes of the calling token, of the last 7 days, in scopes the user still reads SHALL be undoable; a write that touched a project kept away from assistants or whose restore would place something in one, another token's write or an unknown id SHALL be refused with nothing written. Undoing twice SHALL change nothing the second time. Devices converge on the restored values at their next sync by last writer wins. The tool SHALL NOT be offered to tokens limited to workspaces, to agent accounts or in the in-app assistant.

#### Scenario: Undo that move
- **WHEN** an assistant moved "Paint the hall" and "Fix the shelf" from Home to Work, the user then moved "Fix the shelf" by hand, and the assistant calls `undo_write` with the move's `write_id` and `confirm: true`
- **THEN** "Paint the hall" is back in Home, "Fix the shelf" stays where the user put it and is reported `changed_since`

#### Scenario: Preview first
- **WHEN** the assistant calls `undo_write` without `confirm`
- **THEN** the result lists what would be restored and nothing changes

#### Scenario: A created task
- **WHEN** the assistant undoes a `create_tasks` call
- **THEN** the created task is in the Trash and can be restored

#### Scenario: Not this token's write
- **WHEN** another token, or a made-up id, is passed to `undo_write`
- **THEN** the call is refused and nothing changes

#### Scenario: Undo the undo
- **WHEN** the assistant calls `undo_write` with the `write_id` an undo returned
- **THEN** the original call's changes are back

#### Scenario: Too old or kept away
- **WHEN** the write is more than 7 days old, or its task is now in a project kept away from assistants
- **THEN** the call is refused and nothing changes
