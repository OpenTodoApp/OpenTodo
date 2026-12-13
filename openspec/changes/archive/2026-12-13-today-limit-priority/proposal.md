# Proposal

## Why

With a Today limit on, slots are filled first come, first served, so a P1 added after ten lower-priority tasks lands in the folded **Waiting for a slot** group, where it is easy to miss (GitHub issue #2131). The most important work should be in the visible list.

## What Changes

- **Slots fill by priority.** After today's focus and the tasks let in with Take a slot, the remaining tasks fill the slots P1 first, then P2, P3 and no priority. Within a priority the order is as before: Earlier oldest due first, then by creation time, ties by id.
- **A P1 on a full day takes a slot.** The last task in fill order goes back to waiting; nothing is written.
- **The same rule everywhere.** The web app, `today_summary` (MCP/agents) and `ot today` share the rule through `closedList.vectors.json`, so all three change together. Settings' Today limit description and the docs say "by priority".

Unchanged: the focus and taken slots come first and are never pushed out by priority; a time, a deadline or Display options never reshuffle the slots; the Waiting group lists its tasks in fill order; no setting is added.

## Capabilities

### Modified Capabilities

- `today-closed-list`: "Slots and the Waiting for a slot group": the automatic fill is by priority, then first come, first served.

## Impact

- `web/src/lib/closedList.ts`, `closedListPrefs.ts`, `closedList.vectors.json`, `internal/closedlist`, `internal/agenttools/read_closedlist.go`, `internal/cli/closedlist.go`, the `today_summary` tool description, Settings copy and its translations, `docs/today-limit.md`, `docs/cli.md`, `docs/architecture.md`.
- No data change, no new op field, no new dependency.
