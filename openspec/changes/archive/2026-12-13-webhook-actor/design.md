## Context

`sync.Change.UserID` is the author of the batch, and `webhook.Service.enqueue` already has it when it builds a body. The activity endpoint names the same person as `actor` with `actorName`.

## Decisions

**D1. `actor` is an object or null, in the envelope.** `{"id": "<user id>", "name": "<display name>"}` beside `source` and `device`, not inside `data`, because it describes the change, not the entity. The name is the account's name, else its email, the rule `sync.UserNames` already applies. Alternative rejected: `actor_id` and `actor_name` as two strings (two fields to keep together).

**D2. Null for changes no person made.** A batch with origin `rule:<id>` (a routine) has `actor: null`, though it runs as its owner: a receiver that reads `actor` as "a person did this" must not treat a routine as its owner. Held note events (`note.created`, `note.updated`) also carry `null`: one delivery gathers up to 30 minutes of edits, possibly by several members, and the hold row records the recipient, not the authors. `note.deleted` is sent at once and names its actor.

**D3. Ping carries none; old bodies are resent unchanged.** The field is `omitempty` on the raw value, set to `null` explicitly for D2. A ping body is the documented signature test vector, so it stays byte-identical. A delivery queued before the upgrade is redelivered without `actor`, which receivers read as "unknown".

## Data model

None: no op field, no column. Payload version stays 1 (additive).

## Risks

A receiver that rejects unknown envelope keys breaks. docs/webhooks.md already says payloads only grow within version 1.
