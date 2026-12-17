# Add and open from a list's quick add

## Why

After adding a task from a project's quick add, people often want to go on in its details: labels, priority, notes, attachments (#3138, asked on Discord). Enter adds and keeps the box ready for the next task, so today they have to find the new row and open it. The command bar's Add mode already has Shift+Enter for add and open, but in a list's line Shift+Enter starts the notes.

## What Changes

- In a list's quick add (the list's line and a section's add row), <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>⌘</kbd>+<kbd>Enter</kbd> on a Mac) adds the task and opens it in the side panel, or as its page where the screen has no side panel. No "Added to …" note follows, since the task is open.
- The same key works from the quick-add notes field, and in the command bar's Add mode, which keeps Shift+Enter too: one key for add and open everywhere.
- Enter keeps adding and staying in the box, so fast entry of several tasks is unchanged. No setting (the issue's option 1).
- The key is a new row in the shortcut registry, so the cheat sheet and the keyboard guide list it.

No new setting, op field, route or dependency. Not **BREAKING**.

## Out of scope

- A setting "After adding: stay in quick add / open the task" (option 2 of the issue).
- The phone's add sheet, which has no keyboard shortcut row.

ROADMAP.md: none (a refinement of `natural-language-capture`).

## Capabilities

### Modified Capabilities

- `natural-language-capture`: a new requirement "Add and open from quick add".

## Impact

- `web/src/app/QuickAdd.tsx`, `web/src/app/quickadd/NotesLine.tsx`, `web/src/app/task-list/useListScreen.tsx`, `web/src/app/task-list/afterListAdd.ts`, `web/src/app/TaskListView.tsx`, `web/src/app/Sections.tsx`, `web/src/lib/shortcuts.ts`; `docs/quick-add.md`; `changelog.d/Added/quick-add-add-and-open.md`.
