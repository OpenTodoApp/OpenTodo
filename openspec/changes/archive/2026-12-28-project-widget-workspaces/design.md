## Context

The Project widget already has a per-instance preference, row renderer, completion flow and configuration sheet. The web publisher already prepares Today, Inbox and saved views. The workspace filter cannot match without both workspace names and a task lookup.

## Decisions

1. Build the partition once from all tasks and projects, including ancestors that a filtered list omits. Pass it to the shared query evaluator for saved views and Today's chosen view.
2. Keep membership and ordering in the web engine. Publish bounded Today and Inbox rows per workspace to capable Android shells. Reuse the built-in day, assignment, rest and placement rules. Selecting a subset uses its own rows even when another workspace fills the ordinary widget.
3. Reuse the Project picker's sheet, existing list choices and theme. Store stable IDs for the selected source and workspaces, or a distinct All workspaces choice following the account's exclusions. Concatenate selected lists in workspace order. Tapping the list opens its normal route without changing the app's workspace. Existing project and view ids continue to work.
4. No new screen, navigation destination, layout pattern, background bridge, op, dependency, external call or additional always-visible control. The two list choices use the same picker pattern as existing choices.

## Risks

A lock or account change must remove private rows. Missing workspaces never broaden a selection. Older receivers keep their current payload. Large publications must leave the existing widgets usable and retain the correct counts.
