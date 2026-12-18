# Named queries in the Filter menu

## Why

GitHub issue #3115: a query used again and again (`(no date | due before tomorrow) & !subtask`) has to be typed into Custom… each time. Saved views are separate destinations, and the quick filters are a fixed list, so there is no way to narrow the list on screen with one's own query in one choice.

## What Changes

- The Filter menu (Inbox, Today, Upcoming, a project) lists the person's named queries after the quick filters. Choosing one sets the list's query filter to it, as Custom… does; choosing it again clears it.
- "Add filter…" in the menu asks for a name and a query in the filter language, checked by the parser before it is saved; saving applies it.
- "Edit quick filters…" lists the named queries after the quick filters, each with Edit (the same form in place) and Remove.
- The named queries are one preference of the account, synced to the person's devices and encrypted with the account's end-to-end encryption like a saved view's name and query.

No new mandatory environment variable, no change to the op log format, routes or existing stored fields: one new additive `user_prefs` field, `quick_queries`.

## Out of scope

- Reordering named queries among themselves or among the built-in quick filters.
- Named queries on pages without a query filter (Calendar, saved views), and on the native apps.

ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `filter-queries`: named queries in the Filter menu.
