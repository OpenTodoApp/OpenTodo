# Design

## D1. Completed tasks join the tree

The list layout already builds its rows from one task tree (`treeParts`: the Later split, the tree, the section buckets), and the tree orders siblings by position. With the choice on, the project's completed tasks (not skipped habit occurrences, not deleted, through the view's query and duration filters) are added to the open tasks before the tree is built (`withCompletedInPlace`). Each then lands under its parent and in its section exactly where it was, and every grouping, sort, fold and keyboard path that works on the tree works on it unchanged. The rows are the existing completed rows (ticked, struck through), so unticking reopens a task where it stands. The Completed group and the per-section completed lists (`doneBySection`) are empty while the choice is on, so nothing is shown twice and no "n completed" or hidden-count line appears.

The merged list is a new array, so the incremental tree patch (`patchTreeParts`) falls back to a full build when it changes; a project list is small enough for that, and nothing changes while the choice is off.

## D2. A device preference beside Show completed tasks

Stored as `list-completed-in-place:<project>` in the device's meta, read with a live query, like `list-completed:<project>`. It only applies while Show completed tasks is on, in the list layout, outside the timeline and outside reusable lists, so the board's Completed column and the reusable list's group are untouched. The menu offers it only where it applies.

Superseded by `completed-everywhere` D1 and D3: both choices are synced and live in Display options; the device's old values are still read until a synced choice exists.

## D3. Sub-projects open in place

`useSubProjectList` takes the page's choice and adds each open sub-project's completed tasks the same way, cached with the inputs it was made from. A sub-project's arrow still depends on its open count, so a sub-project with only completed tasks stays closed, as today.

## Data model

None. Both preferences are device-local meta; no op is written. Offline it is the same; there is nothing to converge.

## Interface budget

No new chrome row, task property, sidebar destination, scroll region or shortcut: one menu item, offered only while Show completed tasks is on in the list layout.

## Size

No dependency; a few hundred bytes.
