## Why

People who share a list with someone at home (groceries, chores, a trip) want to know when the other person changes it, without opening the app. The December 2026 user survey asks for "alerts when someone changes a shared list", and a user who moved from Todoist to share tasks with their partner calls notifications for shared tasks their top priority. Today a shared list only shows an unread dot and the Updates feed (`activity-feed`) once the app is open; the bell and device pushes cover assignments, mentions, ready-to-start tasks and status changes of tasks assigned to you (`task-assignment`, `reminders`), never "Anna changed Groceries".

## What Changes

- A personal switch per shared list, **Notify me of changes**, in the project menu, off by default. It is a new field of the personal `project_prefs` row, so it syncs to the person's own devices, works offline and is never seen by other members.
- While it is on, a change someone else makes to the list's tasks (a task added, edited, completed, reopened or deleted, or a comment added) tells the person, grouped: **"Anna changed 3 tasks in Groceries"**. Moving tasks around (order, section, nesting) does not count, as it does not count as unread in Updates.
- The bell holds one entry per list until it is read: later changes add to its count and names instead of adding rows. Opening it opens the list.
- Web Push sends the same grouped alert to the person's devices with push enabled, after the list has been quiet for a short while (at most one push per list every 2 minutes), with the list's name and the tasks' titles only when the device opted in to titles and the account is not end-to-end encrypted. The per-list switch is the opt-in: there is no extra per-device category.

## Out of scope

- Delivery channels (ntfy, Pushover, Gotify, webhook): a later change can add a `changes` event.
- Showing pushes other than reminders in the Android app (it drops them today) and push to the iPhone app (paused relay, #1377): separate changes.
- Comments on tasks assigned to you without a mention, and a switch for a whole workspace.
- A digest by email.

No new environment variable, no **BREAKING** change; one additive op field (`project_prefs.notify_changes`). It enhances the existing notifications behind "Shared projects" and "Assignees and in-app notifications"; ROADMAP.md is unchanged.
