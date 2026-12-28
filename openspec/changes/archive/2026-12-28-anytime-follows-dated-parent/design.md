# Design

## D1. One rule: the subtask is in Anytime only while everything above it would be

A task above a subtask holds it back when it is open and one of these is true:

- it has a do-on date (`due`), past, today or ahead;
- it has a `deadline`;
- it has a `start`: `someday` or any date, including a start that has come (a started task is in Today until dealt with);
- it has a `sector`, of any period, current, carried or ahead;
- it is blocked by an open task.

That is Anytime's own test (no date of any kind, no start, no sector) plus blocked, which keeps an undated blocked parent itself in Anytime, dimmed, while its subtasks wait under it (unchanged from `anytime-follows-parent`). The rule no longer reads today's date, so the web app, the on-device assistant, the agent tools and `ot` cannot disagree on a day boundary.

The walk up `parent_id` is unchanged: completed ancestors are skipped, an unknown id or a loop ends it.

## D2. A parent with only a deadline

It holds its subtasks back. A deadline puts the parent itself in Upcoming and then Today, never in Anytime; it is the day the whole task, steps included, must be done by, so its undated steps share it. Leaving them in Anytime would show steps with no hint of the deadline they serve, which is the complaint this change answers.

## D3. Where the subtasks are found

Nothing new is drawn. The parent is in Today, Upcoming or its project with its subtask progress, and opening it lists the steps. With Nest subtasks on, Today already appends undated subtasks under a parent listed there (`todayContextChildren`), marked as shown for context. No subtask is listed twice.

## D4. Where it lives

Unchanged files: `web/src/lib/heldBack.ts` (`holdsBack`, `heldBack`; `sectorAhead` and the `today` argument removed), `internal/inbox/held.go` (`HoldsBack`, `HeldBack`), the on-device assistant (`web/src/lib/assistantDevice/read.ts`, which now passes due and deadline), `internal/agenttools` and `internal/cli`. Anytime's incremental update already works the list out in full when a task with subtasks changes, so a parent gaining or losing a date moves its subtree at once. Native screens draw the lists the web engine computes; no widget lists Anytime.

## Data model

None: derived from `parent_id`, `due`, `deadline`, `start`, `sector`, `blocked_by`, `completed_at` and `deleted_at`, which already sync. No dependency, no effect on image size or memory.

## Interface budget

No screen changes layout: Anytime lists fewer rows. No chrome, property or shortcut is added.
