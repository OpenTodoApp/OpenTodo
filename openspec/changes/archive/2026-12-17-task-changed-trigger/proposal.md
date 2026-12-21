# "A task is changed" trigger

## Why

GitHub issue #3094: a person triages new tasks with a `review` label and wants it removed once they give the task a date or move it to a project. No trigger fires when a date is set or changed (*A task is due* and *A task's date passes* fire when the date arrives), and *A task is moved* names one project, so it needs one routine per project and never covers dates.

## What Changes

- A new trigger kind `task.changed` (*A task is changed*) with a `fields` list: one or more of `due` (date), `deadline`, `start`, `project`, `section`, `priority` and `assignee`. It fires once per synced edit that changes at least one chosen field of an existing task, never when the task is created.
- In the routine editor the trigger's details are toggle buttons for the fields, as the weekdays of a schedule; at least one stays chosen (the default is the date). The When card reads "When a task changes (date, project)".
- The existing conditions, loop protection (a routine's own batch never fires it), chain depth and limits apply unchanged.

No new mandatory environment variable, no op-log change, no new route. The trigger value is a rule field the sync already carries as JSON; older clients list a routine with this trigger as made by a newer version (switch and delete only), as for any unknown kind.

## Out of scope

- Title, notes and custom fields: they change while typing and the title and notes are end-to-end encrypted for some accounts. If they are wanted later, the quiet period of *A note is edited* could suit them.
- Labels and completion: they have their own triggers.
- Telling the routine the old value of a field.
- Teaching the routine-drafting assistant prompt the new kind (it keeps drafting with the other kinds; a later change can add it with its vectors).

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `automation-rules`: the trigger set gains `task.changed`; event derivation names the changed fields.
