# Design

## D1. Today: the same eligibility, applied again under each contextual row

The context map (open, filtered, outside Today, undated or future, by parent) is already built for every task. Appending becomes recursive: after a contextual row is added, its own eligible children are added under it. A task already in the tree is never added again, so a Today row is never adopted by a contextual one; a grandchild due today keeps its row with its breadcrumb.

## D2. Today: the project tree's fold

A contextual row with contextual rows under it folds like any row of the tree: the arrow, Left and Right, the per-device collapsed set, open until folded. The native lists get depth and fold from the same rows. Starting folded would need a second, inverted store that every fold caller (web, native bridge) would have to know; the tree's own fold keeps one rule for every list.

## D3. A task's Subtasks: folded each time

The Subtasks list is a checklist of one task: a fold arrow before the checkbox of a subtask that has its own, folded each time the task is shown (component state, nothing stored), so a long tree never pushes the notes away. Opening it lists the subtask's children in manual order, indented 20 px per depth, with the same row parts. The heading's count, the One at a time switch and the move handles keep to the first level.

## Data model

None.

## Interface budget

No new chrome above the list; the fold arrow is the tree's existing control (docs/design-patterns.md, tree rows). No new shortcut.
