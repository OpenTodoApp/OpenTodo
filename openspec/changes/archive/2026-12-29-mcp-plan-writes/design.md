## Context

Objectives, frames and slots are personal entities written through the op log (`plan-objectives`, `calendar-frames`, `calendar-slots`). REST checks their values before writing; sync accepts any value the op schema allows so devices converge. Assistants have only read tools for them.

## Decisions

**D1. MCP only, one item per call.** The nine tools are registry write tools, so the MCP write gate (owner and user switches, `agent` scope), the per-token limits, the `agent.write` audit, device `agent:<token-id>` and `write_id` for `undo_write` apply unchanged. The in-app assistant leaves them out (its review screen does not describe them), the agent REST routes do not map to them, and routines have no step for them. Each call changes one item, like the view tools; results carry ids and statuses only.

**D2. The REST checks.** Objective: title 1-140 characters on one line (op schema), period a quarter or ISO week, at most 5 open per period, refused with `too_many_objectives` when a create, a move to another period or a reopen would make a sixth. Unlike REST, reopening into a full period is refused too, so an assistant cannot go past the limit. Frame: title 1-200, weekdays a list of distinct 1-7, start before end on the same day, `#rrggbb` colour, from/until dates in order, at most 50 live frames. Slot: date, start, 15-480 minutes in steps of 15, colour, at most 20 distinct task ids.

**D3. Only what the assistant can see.** A frame's planning source must name a live project, label or saved view the assistant can see: projects kept away from assistants are not. A slot's listed tasks must be live tasks the assistant can see (not in a project kept away). When an assistant replaces a slot's list, ids of tasks it cannot see that the slot already listed are kept, so the assistant never removes what it could not read.

**D4. Slots date their tasks.** As the app's "Add tasks to a slot" and "Move, resize and delete a slot": a task newly listed is given the slot's date without a time unless it already has it, and is taken out of that day's other slots, in the same write; a task the caller may not date (viewer of a shared project) refuses the whole call unless it is already due that day. When a slot changes day, its shown tasks the caller may date follow it; the others stay. Trashing a slot leaves its tasks on their day.

**D5. Objectives switch.** The tools work whatever the `objectives` preference says: objectives stay available through the API, CLI and MCP while the strip is hidden (`plan-objectives` "Objectives switch").

**D6. Encrypted accounts.** The title is the content field of each tool: an encrypted account's assistant sends a ciphertext envelope (`ot mcp --decrypt`) or, through an opted-in device, plaintext the device seals; plaintext without either is refused with `encryption_enabled`, as for every write tool.

**D7. Reach.** The tools are not added to the tools a token limited to workspaces may call: these are account-wide records, so such a token gets `token_restricted`.

## Data model

None: existing `objective`, `frame`, `slot` and `task.due` fields. Offline devices converge per field by last writer wins at their next sync.

## Risks / Trade-offs

A slot write can change several tasks' dates; the result lists the slot only, and `undo_write` restores the dates with the slot. No container size or memory change.
