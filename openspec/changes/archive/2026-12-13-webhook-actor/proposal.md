## Why

A webhook delivery says where a change came from (`source`, `device`) but not who made it. A receiver that treats an assignment by a given person as an approval has to call `GET /api/v1/tasks/{id}/activity` afterwards, which a workspace-limited token cannot do (GitHub issue #2763).

## What Changes

- Every delivery of a data event (`task.*`, `comment.*`, `project.*`, `note.*`, `rule.fired`, `import.*`) carries `actor`: `{id, name}` of the person whose change it is (the name, else the email, as the activity endpoint shows), or `null` when no person made it: a routine's change, and a note event, which can gather the edits of several people while it waits for quiet.
- `ping` carries no `actor`, so the documented test vector and its signature are unchanged. A redelivery resends the stored body as it was.
- Additive: payload version stays `1`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `webhooks`: the payload names the actor.

## Out of scope

- An actor on held note events (it would need the hold to remember each author).
- Filtering deliveries by actor.

## Impact

- `internal/webhook` (envelope, enqueue, notes, imports); `docs/webhooks.md`. No op schema change, no new route, no migration. Advances no ROADMAP row; it answers issue #2763.
