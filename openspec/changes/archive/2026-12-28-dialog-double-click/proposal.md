## Why

With "Open tasks: In a dialog", a click opens a task in the dialog, but a double-click on a row still opens the task's page (GitHub issue #3808). Under "Click a task to: Select, then edit the title", the server's default, a double-click is how a mouse opens a task, so the dialog seemed not to work. The calendar's double-click already opens the dialog.

## What Changes

- A double-click on a task row or board card opens the task dialog while "Open tasks: In a dialog" shows tasks there, and the page otherwise.

## Impact

- `web/src/app/panel.ts` (`openTaskWhole`), the lists' double-click (`useListBindings`, Filter results, method groups, Nearby).
- No data, op or server change.
