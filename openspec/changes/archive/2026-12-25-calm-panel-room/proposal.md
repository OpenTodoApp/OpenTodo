## Why

Since calm-precise-desktop made the side panel the default (`task_open` empty means `panel`), every list on a wide screen keeps an empty "No task selected" pane beside it, about 40% of the width, before anyone has chosen a task. The approved calm direction showed the list at full width with the task pane appearing when a task is open. The maintainer's condition was that it must not be overwhelming.

## What Changes

- For a user who never chose how tasks open, the side panel takes no room while it shows no task. The list keeps the whole width, and the panel appears when a task is shown (a click, Enter, `j`/`k`).
- A user who chose "In a side panel" in Settings keeps the panel and its empty pane as before.

## Impact

- `web/src/app/PanelHost.tsx` (when the empty pane shows) and its test in `web/src/app/sidePanel.test.tsx`.
- Spec: `web-app` "Task details in a side panel".
