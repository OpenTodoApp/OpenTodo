## Decisions

### D1. Copy, not move
The issue's lists are made again and again from the same recipes, so the sources stay. Moving a tree into a project (and back) is #1499, a different action: it turns the parent into the project and keeps completed work. The two can share the picker later.

### D2. Direct open subtasks become top-level tasks
A shopping list is flat. Deeper levels stay with their parent's source. Completed subtasks are not copied.

### D3. One task per title
Duplicates are merged by title, ignoring case and surrounding spaces, and an open top-level task of the destination with that title counts as already there. The first one wins; no quantities are summed.

### D4. The task menu, with Create in the picker
The item sits beside **Move to project** and only shows when a chosen task has open subtasks. The picker is the existing project picker; its Create choice makes the new project in the same batch. Rejected: a dialog with options (merge, link to source), which the issue lists as "possible" and the bar asks to leave out.

### D5. No source link
`origin` has a closed set of kinds and a new kind would be a schema change; the link back is left for later.

## Size
The copy code loads when a target is picked. The menu item and the subtask check add about 0.2 KB gzip to the entry chunk (measured 362.7 KB against 363 KB).
