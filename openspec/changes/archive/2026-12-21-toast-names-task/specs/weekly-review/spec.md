## MODIFIED Requirements

### Requirement: How the day went
The Done step SHALL show, computed on the device from local rows with nothing written:
- the tasks completed on the day being closed, in completion order, as compact rows whose tick is a checkbox;
- above them, one lead line with planned (the open and completed tasks Today listed on the day being closed) and done (tasks completed on that day, as Statistics counts completed);
- when a focus was chosen for that day, the focus as "n of m".

Unticking a row SHALL reopen its task as one ordinary write with its Undo toast, through the operation log like any reopen (offline through the outbox, converging per field by last-writer-wins); the task then counts as open, so the figures follow, and What moves SHALL list it unless it is assigned to an account other than the viewer, which Today leaves out (task-assignment "Personal views hide tasks assigned to others"); such a task SHALL stay as it is when the day is closed. A task that Today does not list (undated, due later, in Someday) SHALL show "Reopened" as its reason and no choice selected, and SHALL stay as it is when the day is closed (counted as kept) unless the user chooses Tomorrow, Later, Someday or Done already for it; its menu offers "Leave as it is" in place of Keep in Today. The row SHALL stay on the Done step for as long as the screen is open, also after leaving the step and coming back, so ticking it again completes the task. A task the user may not edit SHALL show its tick without offering the change. Nothing else on the step writes.

More than eight completed tasks SHALL show the first eight and "and n more", which shows the rest in place. Deleted tasks and skipped habit occurrences SHALL count nowhere. No time, mood or score SHALL be shown, and every device SHALL show the same figures for the same rows.

#### Scenario: A day with a focus
- **WHEN** Today listed eight tasks, five were completed on the local date, and two of the three focus tasks are done
- **THEN** the step lists the five completed tasks and its lead reads 5 of 8 done and focus 2 of 3

#### Scenario: Not done after all
- **WHEN** the step lists three completed tasks and the user unticks "Renew passport"
- **THEN** the task is open again, the lead reads one fewer done, the row stays with an empty tick, the toast reads "“Renew passport” reopened" with Undo, and What moves lists the task on Tomorrow

#### Scenario: Not done after all, not due today
- **WHEN** the user unticks a task due next Tuesday and a task in Someday, then closes the day without choosing anything for them
- **THEN** both are listed on What moves as Reopened with no choice selected, the first is still due next Tuesday and the second still in Someday after the close, and choosing Tomorrow for one of them would have moved it to tomorrow

#### Scenario: Not done after all, assigned to someone else
- **WHEN** the viewer ticked "Water the plants", due today and assigned to Sam, and unticks it on the Done step
- **THEN** the task is open again and its row stays on the Done step, What moves does not list it, and after the close it is still due today

#### Scenario: Agrees with Statistics
- **WHEN** the step says 5 done today and the user opens Statistics for this week on the same day
- **THEN** the per-day chart shows 5 for today

#### Scenario: Nothing was planned
- **WHEN** Today listed nothing and nothing was completed
- **THEN** the step says so in one line and Next still leads to What moves
