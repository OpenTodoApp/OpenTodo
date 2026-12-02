# Design

## D1. One path for tasks and projects

`TaskPath` already draws a page's path: a first step, the parents with the middle ones folded into a "…" menu, chevrons that mirror right to left, and the narrow header's back step (`BackStep`). A sub-project's header passes its top-level ancestor as the first step, the others as the parents, and its own mark and name as the last step. Two props make that fit: `label` names the navigation landmark ("Project path"), and `heading` says the last step is the page's title, so it keeps the title's size and stays beside the back step in a narrow row (a task's title is the heading under its path, so its path drops it there).

Rejected: a `ProjectPath` component. It would repeat the fold, the chevrons and the back step, and the two paths would drift.

Rejected: every ancestor in full. Four levels push the name out of the row; the task path's fold already keeps the line to the top, the nearest and the page.

## D2. Ancestors from local data

The header reads the workspace's live projects (`useProjects`) and walks the effective parents of the sidebar's tree (`projectAncestors` in `lib/projects.ts`, over `buildProjectTree`). A missing, deleted or archived parent ends the path, and a cycle breaks at the member whose parent has the newest clock, so the header always agrees with where the sidebar shows the project.

Rejected: `ancestors()` over the raw `parent_id`. It stops only on a revisit, so in a cycle the project on top of the sidebar would read as a child of the one below it. A move on another device changes the path once it syncs, without a reload.

## D3. Narrow header

The list already knows when its column is narrow (`usePhoneListActions` measures it and hands the header the phone's slots). The header shows the back step exactly when it has those slots from 768 px; below 768 px the phone UI draws its own bar and the path is not shown. The calendar layout does not measure its column, so it keeps the full path, as it keeps its other controls.

## Data model

None. Nothing is written; the path is derived from existing `parent_id` values.

## Size

No dependency. `TaskPath` joins the entry chunk with the project header (about 1 kB minified); `make bundle-budget` confirms it stays inside the budget.

## Interface budget

No new row: the path takes the title's place in the header's one row. No new shortcut, scroll region or task property.
