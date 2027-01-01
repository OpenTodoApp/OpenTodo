## Why

Small evolutions from the issue round of 1 January 2027: a project that includes its sub-projects lists all their tasks in one run, with no way to see which sub-project each belongs to at a glance (#4064); and a board's columns move only from the section menu or the keyboard, not by dragging them like the cards (#3860); and an installed app keeps a light theme's accent as its title bar, which clashes with the theme's page (#3996); a routine can complete or reopen a task but not close it as Won't do, so a tracker's "won't fix" can't be mirrored (#4202); a habit reminded several times a day stays on the calendar at its first time after each check-in (#3903); a small picture fills a note's whole width (#4114); Search is two taps away on a phone (#3763); a task page answers none of the list's keys (#4022); an existing task can't be linked from a person's page, and With is not in a task's Add (#4236); a Todoist rule loses its time, its start and "every!" on import (#3738); a task that grew into a project can't become one (#1499, the task-to-project half); a phone shows no sum of a Number field (#3791); a section heading can't be reached from the list's keys (#3784, the keyboard half).

## What Changes

- With **Include sub-projects** on, a project's **Group by** also offers **Project**: the project's own tasks first, then each sub-project in the sidebar's order, headed by its path below the project. Turning sub-projects off reads as the sections again.
- On a board, a section column can be dragged by its heading with a mouse or pen to a new place; a line shows where it lands. Touch keeps the menu's Move left and Move right.
- A theme without its own bar colour gives the browser and phone bars its canvas, light or dark (derivation version 2, so devices re-derive cached themes). OpenTodo's own look keeps its accent bar.
- A rule's, a routine's and a column's Status offers **Won't do** (`"wont-do"`): closed as Won't do as in the app, a repeating task skipping its occurrence; Reopen clears it. Server and device planners share the plan fixture.
- A habit with a daily amount and later reminder times is drawn at its next time after each logged step, until the goal; only the drawing moves.
- The phone's tab bar can hold **Search**: its tab opens the search palette. The touch tablet's rail keeps its own Search button.
- On a task page, F2, c, t, d, e and b act on the open task as they do on a list's selected task.
- A person's add line also offers open tasks that match, to link one; a task's Add offers With while nobody is linked.
- A Todoist rule keeps its time, its start (`starting Jan 5`) and `every!` (after completion) on import, and `every 3 months on the 15th` starts on the next 15th.
- A task with subtasks offers **Turn into a project**: its subtasks become the project's tasks and the task goes to the Trash, with Undo.
- On a phone, a project with Number fields ends with **Total · Amount 175**, and each section with a Subtotal line, as the Columns layout sums them.
- In a list, Shift+U moves focus to the selected task's section heading, where . , F2 and Alt+↑ / Alt+↓ work.
- A note's image has a width, Small, Medium or Full width, set while it is selected; stored as an image attribute and as the Markdown link title.

## Impact

- Web: `lib/listDisplay.ts` (`offeredGroups`), `lib/listGroups.ts`, `app/task-list/useListDisplay.tsx`, `lib/sections.ts` (`moveSectionTo`), `app/boardColumnDrag.ts`, `app/BoardView.tsx`, `lib/theme/derive.ts` and its vectors, `lib/habitCalendar.ts`, `app/calendar/useHabitTimes.ts`, `app/editorImage.tsx`, `lib/richtext*.ts`, `lib/markdown.ts`, `index.css`, three guides, `docs/sync.md`.
- Server: `internal/importer` (Todoist dates),  `internal/ruleval`, `internal/rules` (plan, subtasks), `internal/sync/rule.go` (the on-drop rule's allowed states), the routine-draft prompt. `docs/api.md`, `docs/routines.md`.
- No op field, route or setting is added: `project_prefs.group_by` already carries a string.
