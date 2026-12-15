## Context

Deleting a section is one undoable batch (`planDeleteSection`: the section's deletion and its open tasks moved to "No section"). A new task is one change (`planTask`).

## Decisions

### D1. Only an empty section

The item shows only while the menu's open-task count is 0 and the section has a name, as the report suggests: a section with tasks is a real section. The write checks again on this device's data, so a task that arrived since the menu opened makes it a no-op instead of hiding a task.

### D2. One batch: delete the section, create the task

The task gets the section's name as its title and the section's home (its project, or the Inbox with the current workspace), at the end of the list like any new task, with no section. Both changes go in one `applyBatch`, so the toast reads "Turned into a task" (the notes' existing words) and Undo restores the section and removes the task together. The item uses the notes' existing words "Turn into task" and the arrow icon, so no new message is translated.

### D3. Placement in the menu

A group of its own after Flow and before Delete (menus-one-order: object actions before the destructive end).

## Data model

None: existing section and task fields through `mutate()`/`applyBatch`. Works offline and converges like a section delete plus a task create.

## Interface budget

One menu item, only on empty sections. No row, chrome or property added.
