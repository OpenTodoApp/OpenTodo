# Design: quick-filter-queries

## Decisions

**D1. A field of its own, encrypted.** The maintainer asked for the named queries to live with the quick filters. `quick_filters` is not a content field: on an account with end-to-end encryption its value reaches the server in plain text, while a name and a query are the person's words (a saved view's `name` and `query` are content). So the queries are a new `user_prefs` field, `quick_queries` (`Content: true`), next to it: a JSON array of `{name, query}` in the person's order, `""` for none. A malformed value reads as none, an entry without a name or a query is left out, and keys a newer client adds to an entry are kept on write. Old clients do not know the field and ignore it. One last-writer-wins value, like `quick_filters`: two devices that each add a query offline keep the later list.

**D2. A named query is the list's query filter.** Choosing one writes the list's per-device query filter (`useQueryFilter`), so its chip, Clear filter, Custom… (which then shows the query) and the per-list memory work as they do for a typed query. It is checked while the list's query equals it. Nothing new is evaluated.

**D3. Form.** `QuickQueryForm` (`web/src/app/task-list/QuickQueryForm.tsx`, lazy) has Name and Query fields and Save; Save refuses an empty name and a query `queryError` rejects (marking the field invalid and showing the parser's error), so a saved query always compiles in the list it was saved from. Add filter… shows it as a step of the menu; Edit quick filters… shows it in place of a row, with Cancel. The editor builds each change on its own last write, as the quick filters' editor does, so quick successive edits all land.

## Data model and convergence

One additive field (`UPDATE_OP_SCHEMA=1`), synced as an ordinary op, applied locally first and converging by last-writer-wins; the server's E2EE content list includes it.

## Interface budget

No new row of chrome, shortcut, destination or scroll region: menu items in the existing Filter menu and a step in it. Patterns used: the ActionMenu step (as Custom…) and the Edit quick filters list.

## Dependencies

None; the form is lazy, outside the first load.
