## Context

A view is the user's own entity (`view` in the op schema), created over REST with defaults and checked against fixed option sets; sync accepts any string so newer values stay additive.

## Decisions

**D1. List views only.** `create_view` always writes `kind: list` with the defaults REST writes, and `update_view` refuses a dashboard. Dashboards (panels naming other views) and on-drop rules stay in the app: a rule writes to every task dropped on a column, which an assistant should not set up unseen. No tool deletes a view; `undo_write` can take back an assistant's own `create_view` while nobody changed the view since (mcp-undo-write).

**D2. The same checks as REST.** The option sets move to `internal/viewopts`; REST and the tools read them. The query must parse with `internal/filter` (the grammar devices use), unless it is ciphertext from an encrypted account's own machine, which the server cannot read and stores as given. `sort_by` takes the built-in sorts only (a custom-field sort needs a definition id the assistant has no tool to pick).

**D3. The in-app assistant.** It may propose `create_view`; the review shows "New view: <name>" and the query, applied on the device like every proposal. `list_views` and `update_view` are left out there: the app's disclosure names view names only for Describe it, and changing a view is done in the app.

**D4. Reach.** The tools are not in the list of tools a token limited to workspaces may call, so such a token gets `token_restricted`.

## Data model

None: existing `view` fields, written through the op log with device `agent:<token-id>`; offline devices converge per field by last writer wins at their next sync.

## Risks / Trade-offs

A query is user text and sits inside `untrusted_text` when read. No container size or memory change.
