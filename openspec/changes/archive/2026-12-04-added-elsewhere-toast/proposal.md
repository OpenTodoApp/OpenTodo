# Say where a new task went, with Open

## Why

A task added from a list's quick add that the line places in another list (a date, another project) disappeared from view with nothing pointing at it; only the Inbox said where it went. People want to reach it straight away to add subtasks or fix a mistake (GitHub issue #2432).

## What Changes

- After a list page's quick add, when the new task does not show in that list, a toast says where it went ("Added to Friday", "Added to Garden", "Added to Inbox") with **Open**, which opens the task as its page with Esc going to its own list. The Inbox keeps its own note (inbox-means-unplaced D5), and a row added out of sight in the same list keeps "Added to the bottom of …" with Show.
- The toast does not take focus from the quick add, and the next add replaces it.

Not **BREAKING**: no field, route or setting.

Out of scope: a toast for every add (the list shows the row), the command bar (Shift+Enter adds and opens) and the phone's add sheet.

ROADMAP: not on the roadmap; GitHub issue #2432.

## Capabilities

### Modified Capabilities

- `task-list-presentation`: ADDED "A new task that lands in another list".
