## Why

A task opens as its page, or, with "Open tasks: In a side panel", beside the list. Neither gives a long task room while keeping the board or list in view behind it, the way Notion's Center Peek does (GitHub issue 2828).

## What Changes

- **A third choice for "Open tasks"** (appearance-preferences, modified "Task opening preference"): **In a dialog**, stored as `dialog` in the existing synced `user_prefs.task_open` field. No new field; an older client reads the unknown value as `page` and keeps it.
- **Task details in a dialog** (web-app, new requirement): with that choice, from 1024 px a task opened where nothing docks shows in a large centred dialog over a dimmed page, with the docked task's content (facts, subtasks, attachments, notes, activity, menu with Expand). Escape, a click outside or its Close closes it and focus returns to where it was. Narrower screens and phones keep the task page.

Out of scope: stepping through the list with `j` / `k` inside the dialog, a per-device override, changes to the side panel or to the Inbox's own split, native shells (they keep their own task screens).

ROADMAP: advances no listed item; it answers a user request (issue 2828).

## Capabilities

### New Capabilities

### Modified Capabilities
- `appearance-preferences`: "Task opening preference" gains the `dialog` value.
- `web-app`: new requirement "Task details in a dialog".

## Impact

- `web/src/lib/userPrefs.ts` (`TaskOpenPref`), `web/src/app/AppearanceSection.tsx` (the third segment), `web/src/app/panel.ts` (opening in the dialog), `web/src/app/PanelHost.tsx`, `web/src/app/task-detail/TaskDetail.tsx` (`variant`), new lazy `web/src/app/task-detail/TaskDialog.tsx`.
- No op schema change, no server change, no new dependency, no new environment variable.
