# Proposal

## Why

Today, Upcoming and saved views offer **Nest subtasks** in their Display options (built-in-view-options D5, GitHub issue #1108), but Anytime, Someday and Assigned to me still draw every matching task as a flat row with a breadcrumb. A parent and its subtasks in the same project therefore read as unrelated rows, and a person who arranged Today with subtasks nested has no such choice in the other cross-project lists (GitHub issue #3421).

## What Changes

- **Display options on Anytime, Someday and Assigned to me.** The three views get the display button in their header actions (in the phone bar's slot, or as the phone menu's Display options item) and a panel that offers only **Nest subtasks** and **Reset** while it differs from the default. Their project grouping and fixed orders stay unchanged, so the panel offers no Layout, Rows, Group by, Order by, More options, Completed tasks, Later days, Include sub-projects or Show on rows.
- **Nest subtasks** (off by default) lists a matching subtask under its parent when both are listed in the same project group, indented one level per depth, with the project's collapse toggle, per-device fold state and Left and Right keys. Top-level rows keep the view's order and subtasks keep their manual order. A subtask whose parent is not listed in its group keeps its own row and names the parent in its breadcrumb; the parent is never added to the view. With the switch off, every row stays flat as before.
- **Stored per view and synced.** Each choice lives in the user's personal preferences in three additive `user_prefs` string fields, `anytime_subtasks`, `someday_subtasks` and `assigned_subtasks` (`"nested"` or empty), written locally first, offline-capable and convergent per field. Older clients ignore the fields and keep showing the views flat.
- **Native screens.** Where a native `today` or `list` surface draws nested rows, its row fold is sent for a nested parent, as the contract already carries it (native-lists-polish D2).

Not **BREAKING**: no op field or entity is removed or renamed, no route or API changes, no new environment variable and no new dependency. The three `user_prefs` fields are additive settings, not content.

Out of scope: grouping, ordering, row layout or Show on rows on these three views; Nest subtasks on Inbox, projects or labels; contextual rows outside the views' membership; reordering or manual order on these views; making Anytime, Someday or Assigned to me native list surfaces.

Roadmap: advances no ROADMAP.md row; it is a follow-up to the shipped `builtin-view-options` change (issue #3421).

## Capabilities

### Modified Capabilities

- `builtin-view-options`: adds Display options and Nest subtasks on Anytime, Someday and Assigned to me, and their storage and sync.
- `subtasks`: lets the three cross-project views nest matching subtasks when their Nest subtasks option is on.

## Impact

- Web: `web/src/lib/listDisplay.ts` (the three built-in kinds and fields), `web/src/lib/listGroups.ts` (per-project-group nesting), `web/src/app/task-list/useListModel.ts` and `useListDisplay.tsx`, `web/src/app/views/DisplayOptionsBody.tsx` (leave out Order by and More options when a view offers no order; focus Reset on the switch), `web/src/app/surfaces/useTodayView.ts` and `useListView.ts` (fold on nested rows).
- Server: three fields in `internal/sync/ops.go` `Schema` under `user_prefs`, plus the generated `web/src/generated/opSchema.ts`, `internal/sync/testdata/schema_fixture.json` and `internal/httpapi/testdata/v1_surface.json`. No route, migration, export format change or new dependency. The existing export and own-export import carry the fields with `user_prefs`.
- Docs: `docs/arrange-built-in-views.md`, `docs/group-and-order.md`, `docs/built-in-views.md` and `docs/row-layouts.md`.
- Tests: `web/src/lib/listDisplay.test.ts`, `web/src/lib/listGroups.test.ts`, `web/src/app/nestSubtasksMoreViews.test.tsx`, native fold tests in `web/src/app/surfaces/listView.test.tsx` and `todayView.test.tsx`.
