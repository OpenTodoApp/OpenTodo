# Design

## Context

`builtin-view-options` built the Display options panel on Today, Upcoming and the Inbox, with `ListDisplay` (`web/src/lib/listDisplay.ts`) and `useListDisplay` / `DisplayOptionsBody` shared with projects, labels and saved views. The panel leaves out parts whose value is absent. Today and Upcoming offer **Nest subtasks** there; saved views offer it in their List layout. `listGroups.ts` already builds each group's tree through `buildTaskTree`, sorts top-level nodes, keeps subtasks in manual order and gives a top-level row whose parent is not listed a breadcrumb (`breadcrumbOf`).

Anytime, Someday and Assigned to me share the `flatGroups` branch of `listGroups.ts`: tasks are grouped by project and emitted flat with breadcrumbs. They have fixed project grouping and fixed orders — Anytime and Someday by position, Assigned to me by due date then priority (OpenSpec `manual-ordering`) — and no Display options today.

## Goals / Non-Goals

**Goals:**
- Give Anytime, Someday and Assigned to me the display button and a panel offering **Nest subtasks** (off by default) and **Reset**.
- Keep every option's absent parts out of their panel, and keep their grouping and orders fixed.
- Store the choice per view in additive synced `user_prefs` fields.
- Reuse the existing tree, fold, a11y and row rendering paths so the web list, phone list and native rows behave alike.

**Non-Goals:**
- Group by, Order by, Rows, Show on rows, Layout or Completed tasks on these views.
- Context rows outside a view's membership (Today's contextual subtasks are Today-only), manual ordering or drag moves on these views.
- Making Anytime, Someday or Assigned to me native list surfaces; only nested Today and Upcoming `today`/`list` views send their row fold to a shell.
- Changing counts, badges, the briefing or any task membership.

## Decisions

### D1. Display options with only Nest subtasks

`BuiltinDisplayKind` gains `'anytime' | 'someday' | 'assigned'`. `DISPLAY_KINDS` gives each `groups: []`, `sorts: []`, `groupBy: 'project'`, the view's fixed `sortBy` (`position` for Anytime and Someday, `due` for Assigned to me), `nest: true`, `fields: false` and a new `onlyNest: true`. `fieldsOf` returns only `${kind}_subtasks` for such a kind, so reads and writes touch only that field. `listDisplayOf` returns the fixed grouping and order, the account's row layout and an empty `hidden` list, reading `*_subtasks === 'nested'` as on and anything else as off. `isDefaultDisplay` compares only `subtasks` for an `onlyNest` kind, so Reset is offered only while Nest subtasks is on; `resetListDisplay` clears only that field.

`useListModel` recognizes the three views as built-in display scopes; the shared `useListDisplay` shows the same display button in the header and phone bar. For an `onlyNest` kind it passes the panel a value carrying only `subtasks`, so Rows and Show on rows stay out. `DisplayOptionsBody` already leaves out Group by when `groupOptions` is empty; it now also leaves out Order by when `sortOptions` is empty and More options when no order is offered. `useDisplayKeys` is not registered for a view with no Group by or Order by choices. Reset moves focus to the first control, which on these views is the Nest subtasks switch.

Alternatives:
- *Offer the full Today panel (Rows, Order by, Show on rows) on these views.* It changes their fixed orders and adds three more option families per view, beyond issue #3421 and the fixed-order rule in `manual-ordering`. Rejected.
- *A separate minimal panel component.* It duplicates the switch, Reset and focus behaviour; reusing the generic panel with absent parts keeps one code path. Rejected.
- *Device storage instead of synced preferences.* The issue asks for the choice to follow the user like other built-in view options. Rejected.

### D2. Storage: three additive `user_prefs` fields

`internal/sync/ops.go` adds `anytime_subtasks`, `someday_subtasks` and `assigned_subtasks`, each `kString` with default `""` and documented as `"nested"` or empty. They join the existing synced built-in view options (`today_subtasks`, `upcoming_subtasks`, `inbox_*`). Each write is one op per changed field, written locally first by `mutate('user_prefs', 'me', ...)`. Last-writer-wins is per field, so toggling two views on two devices preserves both. Empty, unknown or out-of-place values read as off and are never rewritten; older clients ignore the fields and keep showing the views flat. The fields are settings, not content: not encrypted, exported with `user_prefs` and restored by its import. The generated `opSchema.ts`, schema fixture and v1 surface record them additively.

### D3. Nesting inside each project group in `flatGroups`

In the shared `label / assigned / someday / anytime` branch of `flatGroups`, when `display.subtasks` is on, each project group's tasks go through `buildTaskTree`, their roots are sorted by each task's index in the view's already-ordered task list, and the tree is flattened with `flattenTree(..., collapsed)`. Rows come from the existing `nodeRow(p)`: depth, effective parent, `hasChildren`, per-device `collapsed`, and a breadcrumb naming the parent for a top-level node whose raw `parent_id` is not in the group. `withImplied` still applies the project heading's implied project (and Someday's implied Someday) to every row.

This keeps the view's order on top-level rows (including Assigned to me's due-then-priority order) and `buildTaskTree`'s manual sibling order under a parent, exactly as Today, Upcoming and saved views do. A parent not listed in the view is never added: its child stays a row of its own with the breadcrumb. No contextual rows are added. `markSubtaskAdds`, `siblingPositions`, the collapse arrows, Left/Right keys and the per-device collapse store all follow the `parent`/`depth`/`hasChildren` fields already present on the rows. With the option off, the branch emits the same flat rows as before, writes nothing and preserves every count and badge.

Alternative: *nest across project groups* (a child moved into its parent's project group). Rejected: these views group by project, and a subtask belongs to its parent's project anyway; requirement is "both in the same project group", as a saved view's Nest subtasks. Alternative: *always nest*. Rejected: changes default output and ignores the opt-in rule.

### D4. Native rows carry the fold

The bridge contract already has `ShellRowView.fold` and `depth` (native-lists-polish D2). `useTodayView` now passes `folds: m.nested` to `todayView`, and `useListView` passes `folds: m.treeView || m.nested`. A shell can therefore draw the fold chevron and indentation for nested Today and Upcoming rows; projects and the Inbox already passed `treeView`. No contract or mobile code change is needed, and Anytime, Someday and Assigned to me remain web pages inside the native frame, as today.

## Data model impact

Three additive `user_prefs` string fields; no migration, no entity or op removal. Existing rows read as `""` (off). The schema generator and fixtures are updated; no content encryption changes.

## Size and interface budget

The panel component and list grouping code already load for Today, projects and labels. The addition is three entries in `DISPLAY_KINDS`, a `onlyNest` branch in `fieldsOf` / `listDisplayOf` / `isDefaultDisplay`, one optional prop check in `useListDisplay`, conditional rendering of existing Order by and More options parts, and one tree-building helper call in `flatGroups`; estimated well under 1 KB gzip, within `web/bundle-budget.json`. No new dependency, route or header row: the display button joins the existing header actions and phone slot. No new shortcut. Text is existing `t()` messages, so no new locale key.
