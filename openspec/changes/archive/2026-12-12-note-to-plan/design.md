## Context

Notes already turn checklist lines into live task links (`note-tasks`, `live-task-lines`) and tasks already carry an origin of kind `note`. A project with sections is a handful of existing ops. What is missing is one command that reads the note's structure.

## Goals / Non-Goals

**Goals:** one step from a structured note to a project you can work through; the note keeps working as the plan.

**Non-Goals:** keeping sections in step with later heading edits; turning nested lines into subtasks; making a project from a task's note.

## Decisions

### D1 Lines and sections
Only top-level items of bullet, ordered and check lists count; nested items stay text (subtasks from indentation would guess too much). The nearest heading above a line, at any level, names its section; lines before the first heading go to the project without a section. Only headings with lines under them become sections, in note order, so the project has no empty sections. Each line is parsed with the quick-add grammar, as Make tasks does. Lines already linked to a task are skipped, so running it twice never duplicates.

### D2 Links both ways
The project's description is a link to the note; every task has origin `{kind: note}`; every turned line becomes a task link with its circle. The note's Tasks from this note and Linked references then show the project without new code.

### D3 Undo and limits
The project, its sections and tasks go out in one `mutate()` call, and the line edits as one closed history step, so a single Undo trashes the project (taking its sections and tasks) and restores the lines. More than 100 lines turns the first 100 and says so.

## Risks / Trade-offs

- A note with no lists makes an empty project with only sections → the command is shown only when the note has at least one line to turn.
