## Context

Show on rows (views-and-display D3) stores the properties a view hides in `hidden_props`; empty shows them all. A Workspace property stored the same way would appear on every row of every existing view.

## Decisions

### D1. Opt-in, stored as `+workspace`

The Workspace property is the one row property that is off by default. `hidden_props` keeps naming the properties a view hides, and an opt-in property is named with a leading `+` while it is shown: `["estimate", "+workspace"]` hides the estimate and shows the workspace. In the client a view's display options still list the hidden properties, Workspace among them unless `+workspace` is stored, so rows read one list. The API accepts `+workspace` in `hidden_props`; an older build drops what it does not know when it reads, and writes the list back without it, which turns the chip off, never on.

Alternative: a new `shown_props` field on views. Rejected: one more op field for one property, and the same opt-in rule in two lists.

### D2. Offered with more than one workspace

The toggle shows in the panel when the user has more than one workspace, or while the view shows it. The name comes from the view's own workspace lookup (the one Group by Workspace uses), so it works in one workspace and in All workspaces. When the chip is shown the project cell no longer carries the workspace mark of All workspaces, so the workspace is said once.

### D3. Where it sits

One line row: among the facts after the property column, the mark then the name, muted, truncating. Detailed row: after the project. Card: before the project. Phone row: a fact after the project, within the row's four.

## Data model

No new field: one new value in an existing string list. Convergence is the list's (last writer wins on the field).

## Interface budget

No new chrome. Off by default, so the number of properties visible by default is unchanged.
