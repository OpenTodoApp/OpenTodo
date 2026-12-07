# Proposal

## Why

GitHub issue #2453: giving an Inbox task a date makes it vanish from the Inbox. The reporter works the Getting Things Done way, where a date does not mean a task is processed: they may still want to give it a project or labels, and a task that disappears at once is easy to lose track of. They ask for dated tasks to stay in the Inbox until they are moved out, "at least as an option".

The disappearance is specified, not a bug. `project-organization` "Inbox is the default container" (from `inbox-means-unplaced`, 2026-10-21) makes a task leave the Inbox when it is scheduled, because a decision about *when* is as much a decision as one about *where*. `inbox-planned-group` (2026-10-23) then kept planned tasks without a project in a folded group at the end of the Inbox, and `inbox-only-inbox` (2026-10-31) removed it again because the owner found dated tasks "in the Inbox" under "Inbox zero" confusing. So the rule stays.

What hurts is the moment of scheduling, not the rule:

- Scheduling an Inbox task from the Inbox's detail pane, a row's keys or a bulk action removes the row at once. The toast says "Date changed", which does not say where the task went, and the user cannot finish processing it (add a project, a label) where they were working.
- Quick add in the Inbox already says "Added to Friday" with a control that opens the view, and Process the Inbox already keeps a decided task in its count. The Inbox list and its pane are the one place left that drops the task silently.

## What Changes

- **A scheduled task stays in sight until the user leaves the Inbox.** When the user schedules an Inbox task while the Inbox is on screen (detail pane, row keys, bulk Actions), its row stays in place, dimmed and marked with where it went ("Friday", "Today", "Someday"). The pane keeps showing it, so a project, labels or a deadline can still be added. The row goes when the user leaves the Inbox, reloads, or the task is changed from another device. The Inbox's counts, its "to sort" meta, Process and Inbox zero do not count held rows. This is device interface state, never synced, the same pattern as a board's held card (`custom-views`).
- **The toast says where the task went.** Instead of "Date changed", the toast reads "Moved to Friday" (or Today, Upcoming, Someday), with Open (as quick add's "Added to Friday") and Undo. Several tasks at once: "3 tasks moved to Friday".

Out of scope:
- The Inbox membership rule (`project-organization` "Inbox is the default container"). A scheduled task is still not an Inbox task, on every device, in the CLI, the API and the agent tools.
- A setting that keeps dated tasks in the Inbox (the reporter's "at least as an option"). See design D1: recorded as an owner question, not proposed.
- Process the Inbox, which already keeps decided tasks counted and announces each decision.
- Scheduling from outside the Inbox (Today, a project, the calendar), where the task was never in the Inbox list.

ROADMAP: an Inbox refinement following `inbox-means-unplaced` and `inbox-only-inbox`; no row changes.

No new environment variable, no change to the op log, op schema, routes or stored fields.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-app`: a new requirement, "Scheduling from the Inbox keeps the task in sight", beside "Standard views".

## Impact

- Web: the Inbox list model (`web/src/app/task-list/useListModel.ts`, `web/src/lib/listGroups.ts`) gains a device-local set of held task ids for the Inbox visit; a marker on the task row; the toast label for date changes made on the Inbox (`web/src/app/undoable.ts`, `web/src/lib/undoActions.ts`), reusing `web/src/app/addedWhere.ts` for the wording; the phone Inbox list; locale catalogues for "Moved to {day}" and its plural.
- Touches the same list model as open PR #2525 (Inbox sections): a held row stays in its section; whichever lands second rebases.
- Docs: `docs/today-and-upcoming.md` (the Inbox section).
