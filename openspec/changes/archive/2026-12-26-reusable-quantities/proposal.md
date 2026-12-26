# Proposal

## Why

A reusable list matches an add only on the whole name, so a quantity has to go into the name and splits one item into many: "Cream 3 dl" and "Cream 6 dl" are two items, and adding "Cream 6 dl" when "Cream 3 dl" is ticked adds a second cream instead of bringing it back (issue 3481, "the wife isn't happy if I come home with 3 dl of cream when she needed 6 dl").

## What Changes

- **Items match without their quantity.** A number at the end or the start of a name, alone or with a common unit or a multiplier ("Cream 6 dl", "Eggs 12", "Milk x2", "2x Milk", "500 g flour"), is the item's quantity. Matching compares the names without it, in the web client and the server alike, pinned by the shared vectors.
- **The add's quantity wins.** A reopened item takes the quantity typed with the add, or drops its old one when none was typed. An open item takes a typed quantity that differs from its own, as one undoable edit with the toast "Changed to {title}"; without a typed quantity it stays as it is.
- **Suggestions by name.** The ticked items suggested while typing are listed by name, matched on the typed name, and a typed quantity is kept on the picked item.
- The API's `reuse` create, `ot add` and the MCP `create_tasks` tool follow the same rules.

The quantity stays in the title: no new field, op or column, so every device, CalDAV, exports and the native screens show it as they show a title today.

Out of scope: a separate quantity field or a quantity column; units beyond the fixed list; adding quantities together; duplicate collapse, which still compares whole names, so two open items with different quantities are both kept. No ROADMAP.md item: an enhancement from user feedback. Nothing is **BREAKING**: no op field, route or variable is added.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reusable-lists`: a new requirement "Quantities on list items"; "Adding an existing item reopens it", "Reusing items through the API" and "Ticked items are suggested while typing" name the quantity rules.

## Impact

- Web: `lib/reusable.ts` (`splitQuantity`, `itemKey`, `retitle`, `withTypedQuantity`), `lib/reuseAdd.ts`, `app/reuseList.ts`, `lib/tickedItems.ts`, `app/TokenSuggest.tsx`; one message in every catalog.
- Server: `internal/reuse` (the Go port), `internal/httpapi/reuse.go`, `internal/agenttools/write_reuse.go`.
- Shared vectors: `quantity` and `retitle` groups and three match cases in `web/src/lib/reusable.vectors.json`.
- Docs: `docs/reusable-list-quantities.md` (new), a pointer in `docs/reusable-lists.md`, `docs/mcp.md`, `docs/cli.md`. Changelog fragment.
