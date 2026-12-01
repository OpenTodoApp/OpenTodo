## MODIFIED Requirements

### Requirement: Close the day steps
Close the day SHALL be a guided sequence of three steps: Done, What moves, and Tomorrow's first thing.
- A progress indicator SHALL fit 360 px. It SHALL be the weekly review's: a numbered circle and the name of each step, the current one filled, without a phase row. A step passed SHALL be drawn and spoken alike: done with a check, except What moves, drawn with an arrow and spoken as decided, not moved yet.
- One step SHALL be shown at a time in the weekly review's step card: the step's icon, its position ("Step 1 of 3"), its title, its content, then Back at the start of the card's footer and Next at its end.
- `[` and `]` SHALL move between steps, and focus SHALL move to each step's title.
- "Close the day" SHALL be offered on every step: as a secondary action before Next on the first two steps and as the primary action on the last. Below 640 px the first two steps SHALL offer Back and Next only, and Enter still closes from the last step; the footer never wraps a label. Closing from an earlier step SHALL apply every decision made so far, and the default for any task not decided.
- Every step SHALL work offline from local rows.

The day being closed SHALL be the user's logical today at the moment the screen opened. It SHALL stay that day until the screen is left, whatever the clock does meanwhile. The figures, the tasks offered, the meaning of "Tomorrow", the carry-over record and the close all refer to it.

#### Scenario: Walk the three steps
- **WHEN** the user opens Close the day and presses `]` twice
- **THEN** the screen shows What moves, then Tomorrow's first thing with the third dot of the progress indicator current, the primary action reads "Close the day", and each move puts focus on the step's title

#### Scenario: One family with the weekly review
- **WHEN** the user opens Close the day on its first step
- **THEN** the stepper shows three numbered circles named What got done, What moves and Tomorrow's first thing, and the step card reads "Step 1 of 3" above "What got done", with Next in its footer as in the weekly review

#### Scenario: Phone width
- **WHEN** Close the day is shown on a 360 px wide screen in English, German, French, Russian or Arabic
- **THEN** nothing scrolls sideways, the three steps are visible in the progress indicator, each row's menu stays on its title's line and its decision takes the line under it with every word whole, and Back and Next are at the step's end on one line each

#### Scenario: Closing across midnight
- **WHEN** the day start is `00:00`, the user opens Close the day at 23:59 on Wednesday with three tasks unfinished, leaves them on Tomorrow, and closes at 00:02 on Thursday
- **THEN** the figures stay Wednesday's, the three tasks are due Thursday, the close is recorded for Wednesday, and Thursday's Today offers "Close the day" for Thursday

#### Scenario: Skip to the close
- **WHEN** the user opens Close the day with four unfinished tasks and activates "Close the day" on the first step
- **THEN** the four tasks are due tomorrow, the day is closed, and Done for today is shown

### Requirement: How the day went
The Done step SHALL show, computed on the device from local rows with nothing written:
- the tasks completed on the day being closed, in completion order, as compact rows whose tick is a checkbox;
- above them, one lead line with planned (the open and completed tasks Today listed on the day being closed) and done (tasks completed on that day, as Statistics counts completed);
- when a focus was chosen for that day, the focus as "n of m".

Unticking a row SHALL reopen its task as one ordinary write with its Undo toast, through the operation log like any reopen (offline through the outbox, converging per field by last-writer-wins); the task then counts as open, so the figures follow, and What moves SHALL list it. A task that Today does not list (undated, due later, in Someday) SHALL show "Reopened" as its reason and no choice selected, and SHALL stay as it is when the day is closed (counted as kept) unless the user chooses Tomorrow, Later, Someday or Done already for it; its menu offers "Leave as it is" in place of Keep in Today. The row SHALL stay on the Done step for as long as the screen is open, also after leaving the step and coming back, so ticking it again completes the task. A task the user may not edit SHALL show its tick without offering the change. Nothing else on the step writes.

More than eight completed tasks SHALL show the first eight and "and n more", which shows the rest in place. Deleted tasks and skipped habit occurrences SHALL count nowhere. No time, mood or score SHALL be shown, and every device SHALL show the same figures for the same rows.

#### Scenario: A day with a focus
- **WHEN** Today listed eight tasks, five were completed on the local date, and two of the three focus tasks are done
- **THEN** the step lists the five completed tasks and its lead reads 5 of 8 done and focus 2 of 3

#### Scenario: Not done after all
- **WHEN** the step lists three completed tasks and the user unticks "Renew passport"
- **THEN** the task is open again, the lead reads one fewer done, the row stays with an empty tick, the toast reads "Task reopened" with Undo, and What moves lists the task on Tomorrow

#### Scenario: Not done after all, not due today
- **WHEN** the user unticks a task due next Tuesday and a task in Someday, then closes the day without choosing anything for them
- **THEN** both are listed on What moves as Reopened with no choice selected, the first is still due next Tuesday and the second still in Someday after the close, and choosing Tomorrow for one of them would have moved it to tomorrow

#### Scenario: Agrees with Statistics
- **WHEN** the step says 5 done today and the user opens Statistics for this week on the same day
- **THEN** the per-day chart shows 5 for today

#### Scenario: Nothing was planned
- **WHEN** Today listed nothing and nothing was completed
- **THEN** the step says so in one line and Next still leads to What moves

### Requirement: Carry over unfinished tasks
The What moves step SHALL list every open task Today lists on the day being closed on one list. Each row SHALL show the task's title, its project and why it is in Today (due that day, open since an earlier day, or started), with:
- a choice of Tomorrow (the default, selected), Later (a day picked in a date dialog, which the row then shows) and Someday;
- a row menu holding Keep in Today and Done already, opened as a small menu beside its button at every width, as wide as its two items.

The step SHALL offer "All to tomorrow", which sets every editable row that Today lists to Tomorrow; a reopened row that Today does not list keeps its own choice.

Keys:
- `j` and `k` SHALL move between rows.
- `t`, `p`, `y`, `h` and `d` SHALL set Tomorrow, Later, Someday, Keep in Today and Done already for the current row and move to the next one.
- `Shift+T` SHALL be All to tomorrow.

A task the user may not edit SHALL show that it keeps its place and offer no choice. No control on the list SHALL complete a task on its own: completing is the Done already decision. Decisions are device interface state until the day is closed: nothing is written or synced by choosing them.

#### Scenario: Default carry-over
- **WHEN** three tasks are unfinished, one due today at 14:00, one overdue since Monday and one started by its start date, and the user closes the day without changing a decision
- **THEN** the first is due tomorrow at 14:00, the two others are due tomorrow without a time, all three leave Today at once, and the toast reads "Day closed · 3 moved to tomorrow" with Undo

#### Scenario: Mixed decisions
- **WHEN** the user presses `y` on the first row, `h` on the second, picks Friday through `p` on the third and closes the day
- **THEN** the first is in Someday without a date, the second is unchanged and still in Today, the third is due Friday, and the whole close is undone in one step

#### Scenario: Read-only task
- **WHEN** one unfinished task is in a shared project where the user is a viewer
- **THEN** its row shows that it keeps its place and offers no choice, and closing writes nothing for it

#### Scenario: Nothing to carry over
- **WHEN** every task of Today is completed
- **THEN** the step says the day is done and offers Next, and closing writes no task change

#### Scenario: Done already
- **WHEN** the user presses `d` on a task that was in fact finished and on a weekly repeating task, then closes the day
- **THEN** the first is completed, the repeating task moves to its next occurrence, both in the same batch and toast as the other decisions, and Undo reopens them with the rest

#### Scenario: Change an earlier decision
- **WHEN** the user set Someday for the first row, moves back to it with `k` and presses `t`
- **THEN** the row shows Tomorrow, and closing reschedules it to tomorrow

#### Scenario: No accidental completion
- **WHEN** the user clicks anywhere on a row or the list
- **THEN** no task is completed or rescheduled until the user closes the day

#### Scenario: Row menu on a phone
- **WHEN** the user opens a row's menu on a 390 px wide screen
- **THEN** Keep in Today and Done already open next to the row's button, each with its icon (the `h` and `d` keys only with a fine pointer), without a sheet over the page

#### Scenario: All to tomorrow
- **WHEN** the user set Someday and Later on two of five rows and presses `Shift+T`
- **THEN** all five rows show Tomorrow

### Requirement: Done for today
After "Close the day" has written the close, the Close the day screen SHALL show one final state in place of its steps:
- the `day-done` illustration;
- "Day closed, <time>";
- one line with the figures of the Done step and the carry-over ("5 done, 3 moved to tomorrow, 1 kept");
- tomorrow's first thing named when one was chosen, and the line for tomorrow quoted when one was written;
- a primary "Back to Today" with focus;
- Undo for the close just made while Reopen would be offered (until the closed day ends), or "Reopen the day" where there is no such close to undo and Reopen is offered. An Undo that restores nothing (its batch is gone from the device) SHALL leave the state shown and offer "Reopen the day" in its place.

When the close is undone (from this Undo, its toast or `Ctrl`/`⌘`+`Z`), the screen SHALL return to the step it was closed from with every decision as it was and focus on the step's title.

It SHALL show no streak, score, comparison or prompt to do more. The state is device interface state: showing it writes nothing, Escape and "Back to Today" return to Today, and reloading the route shows the ordinary first step. Under reduced motion the state SHALL appear with a crossfade only. It SHALL work offline from local rows.

#### Scenario: Close with carry-over
- **WHEN** 5 tasks were completed, the user moved 3 to tomorrow, kept 1 in Today, picked "Send the invoice" as the first thing, wrote "Start with the invoice" and activates Close the day at 18:42
- **THEN** the screen shows the notebook-and-moon drawing, "Day closed, 18:42", "5 done, 3 moved to tomorrow, 1 kept", "Send the invoice" as tomorrow's first thing, the quoted line, focus on "Back to Today", and Enter opens Today with "Day closed, 18:42" at its end

#### Scenario: Undo the close from Done for today
- **WHEN** the user kept one task in Today, closed the day from What moves, and activates Undo on Done for today
- **THEN** the moved tasks are due today again, the day is open, and What moves is shown with the kept task still on Keep in Today

#### Scenario: Nothing was planned
- **WHEN** Today listed nothing and the user closes the day without a note or a first thing
- **THEN** the state reads "Day closed" with the time and "Nothing was planned today", no figures line beyond that, and no quoted line

#### Scenario: Reload
- **WHEN** the user reloads the page while the final state is shown
- **THEN** the Close the day screen shows its first step with "Day closed, 18:42" in its header, as for any closed day

## ADDED Requirements

### Requirement: Undo in Close the day
Close the day SHALL keep, while the screen is open, a list of what was done on it, newest last: each choice of What moves (a row's decision, a later day, All to tomorrow), each choice of tomorrow's first thing, and each tick on the Done step. Choosing what a row already has SHALL add nothing.
- Undo SHALL be shown at the end of the step card's header on every step while the list holds something, and SHALL take back the newest item: a choice returns the decisions and the first thing to what they were before it, writing nothing; a tick is undone as its batch is from its toast, through the operation log, with a field changed since skipped and its task named. A tick already undone elsewhere (its toast, `Ctrl`/`⌘`+`Z`) SHALL not count, and SHALL count again in its place once redone.
- `Ctrl`/`⌘`+`Z` outside a text field SHALL do the same while the list holds something, and otherwise be the ordinary Undo of the device's last change.
- Leaving the screen SHALL drop the list.

Choices stay device interface state: nothing is written or synced by making or undoing them, offline or not.

#### Scenario: Undo a decision
- **WHEN** the user presses `y` on the first row of What moves, `h` on the second, then activates Undo
- **THEN** the second row is back on Tomorrow, the first still on Someday, and a second Undo (or `Ctrl`/`⌘`+`Z`) puts the first back on Tomorrow and hides Undo

#### Scenario: Undo All to tomorrow
- **WHEN** the user set Someday on one row, pressed `Shift+T`, then activates Undo
- **THEN** the row is on Someday again

#### Scenario: Undo a tick
- **WHEN** the user unticks a task on What got done and activates Undo in the step card
- **THEN** the task is completed again and the toast says what was undone

#### Scenario: A tick undone from its toast
- **WHEN** the user unticks a task on What got done, then activates Undo on the toast
- **THEN** the task is completed again and the step card shows no Undo for that tick; a redo with `Ctrl`/`⌘`+`Shift`+`Z` unticks it again and brings its Undo back

#### Scenario: Nothing done here
- **WHEN** the user completed a task on Today, opened Close the day and pressed `Ctrl`/`⌘`+`Z` before choosing anything
- **THEN** no Undo is shown in the step card and the ordinary Undo reopens that task
