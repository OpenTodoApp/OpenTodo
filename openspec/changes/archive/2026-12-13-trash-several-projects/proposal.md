## Why

People who switch from Todoist import their whole history, often hundreds of projects, archive the old ones and then want them gone. The Projects page can tick several projects but only archives them, and the Archived tab restores one project at a time; deleting means opening each project's menu, 200 times (GitHub issue #2727).

## What Changes

- The Projects page's selection bar offers **Move to Trash** next to **Archive**, while every ticked project may go together: the user's own projects that are not shared. It asks first, naming how many projects and how many open tasks go, then moves the ticked projects with their sub-projects (archived or not, down to a shared one, which stays and moves up) to the Trash in one batch with one Undo.
- The **Archived** tab gets the same selection (Ctrl or ⌘+click, Shift+click, Space, Ctrl+A, Escape, **Select projects**), with **Restore** and **Move to Trash** in its bar.
- **Select all** in the page's menu, on both tabs, ticks every listed project the user may tick, so clearing the whole archive is Select all, Move to Trash, confirm.
- Restoring several is one batch with one Undo; each restored project joins this device's list that automatic archiving skips, as restoring one does.

Out of scope: shared projects in the bulk Move to Trash (deleting one is for every member and copies its open tasks to the owner's Inbox, so it stays one at a time from its menu); deleting forever.

## Capabilities

### New Capabilities

### Modified Capabilities
- `project-organization`: Move several projects to the Trash, restore several archived projects, Select all.

## Impact

Web: `lib/ops.ts` (`deleteProject` now built on `planDeleteProjects`, same changes for one project), `lib/projectsTrash.ts` (new, in the Projects page's chunk), `app/projectBulk.tsx`, `app/ProjectsView.tsx`, `app/ArchivedProjects.tsx`, `ui/patterns/ListRow` (its click hands over the event), `lib/archive.ts` (the tab's order). No op schema change: the batch writes `project.deleted_at`, `project.parent_id` and `project.archived`, as deleting, moving and restoring one do. Five new messages, translated in every shipped language.
