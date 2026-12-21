## Why

The Inbox count reads 7 for one task with six open nested subtasks, while the Inbox shows one task with the subtasks under it (GitHub issue #2807). A count should match the rows at the top of the list it names.

## What Changes

- The Inbox count (sidebar, Inbox header "N to sort", phone tab bar, the counts the native apps' tab bars show) counts top-level Inbox tasks: a task with its open subtasks counts once; a subtask counts when its parent is not in the Inbox (done, or placed).
- A project's sidebar count (and its roll-up into a collapsed parent), its Sub-projects rows and its list's group counts (Tasks, sections, Later) count top-level tasks the same way.
- Today, Assigned to me, labels and saved views are unchanged: they list each task on its own row with its parent named, so each task is a row and counts.

## Capabilities

### New Capabilities

### Modified Capabilities
- `project-organization`: open task counts count the top-level rows of the Inbox and of a project.

## Out of scope

- The Inbox home-screen widget's header count, which the Android widget also uses to say how many more rows the app has; it keeps counting the rows it lists.
- Counts the server, the command-line client and the assistant tools report (lists of tasks, not sidebar counts).
- The app icon badge, which counts Today (unchanged).

## Impact

- `web/src/lib/sidebarCounts.ts`, `web/src/lib/liveTasks.ts`, `web/src/lib/listGroups.ts`, `web/src/app/tabCounts.ts`, `web/src/app/task-list/useSubProjectList.ts`; the bridge counts fixtures. No op, no data change, no new route. Advances no ROADMAP row; it answers issue #2807.
