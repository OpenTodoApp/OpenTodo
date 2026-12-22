## Why

A subtask typed in an Add subtask field keeps its words as the title: "Book hotel tomorrow p1" makes a subtask called exactly that, while the same line in quick add is due tomorrow with priority 1 (GitHub issue #3326, "parsing of dates and priorities from the title of a subtask broken?"). People expect one way of typing a task.

## What Changes

- A subtask typed in an Add subtask field (the task's panel and page, the `a` line, the row menu's Add subtask and the "Add a subtask" line in lists) is read with quick-add syntax while parsing is on: dates and times, priority, labels the account has, repeat, estimate, energy, part of the day.
- It stays in its parent's project: a `#name` is not read and stays in the title.
- Unchanged: a pasted list of subtasks and Make subtask from notes keep each line as the title; parsing off on the device keeps the line as typed.

## Capabilities

### Modified Capabilities
- `subtasks`: "Create subtasks" reads a typed line with quick-add syntax.

## Impact

`web/src/lib/ops.ts` (`createSubtaskFromLine`), `web/src/lib/noteTasks.ts` (`lineInputs` without projects), the two add fields. The reader stays a lazy chunk, loaded on the first add. No op or schema change; native screens add subtasks through the same engine.

Out of scope: chips while typing in the subtask field (the line is read when it is added). Advances no ROADMAP.md item (a fix).
