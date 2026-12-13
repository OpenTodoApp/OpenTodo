## Context

The Inbox and a project's list are trees: `buildTaskTree` over the list's tasks, where a task whose parent is not in the list is a root. Today, Upcoming, Assigned to me and saved views are flat: each task is its own row with its parent named. The sidebar counted every open task in both kinds of list.

## Decisions

**D1. A count is the number of top-level rows of its list.** In the Inbox: an Inbox task whose parent is not an open, listed Inbox task. In a project: an active open task whose parent is not an open task of the same project. This is the tree's roots, so the count follows the rows without building the tree. Flat lists keep counting every task, since every task is a row there.

**D2. The incremental update stays row by row, with two more full recomputations.** `patchSidebarCounts` adds and subtracts per changed row. A subtask's place at the top depends on its parent, so the counts are worked out in full when a task with subtasks changes what they read of it (placement, parent, project, open or listed), and when a task and its parent change in one write. The randomised equivalence test checks the patch against a full recomputation.

**D3. One Inbox number.** The header ("N to sort"), the tab bar and the native tab bars' counts read the same function (`inboxRow`), as before.

## Data model

None: counts are derived on the device and never stored. Offline and after sync, they follow the local rows as before.

## Interface budget

No new element: numbers change, nothing is added.

## Risks

Someone who expects the Inbox number to tell every open item in it sees fewer. The subtasks stay visible under their task, and the task row shows its subtask progress.
