# weekly-review Specification

## Purpose
A guided weekly review built into the app: four steps with live data (get clear, look back, next actions, look ahead), a record of when the last review was finished, and a sidebar marker when a review is due.

## Requirements

### Requirement: Review steps
The weekly review SHALL offer eight steps in order, grouped into three phases. Each step SHALL show live data and whether it is done.

- **Get clear**
  - Get clear: the Inbox. Done when it is empty.
  - Mind sweep: always done.
  - Notes: the notes Resurface would bring back (notes-resurface "Resurface queue"), every due note not decided today, with Resurface's decisions. Done when none is due, or when Notes per day is Off.
- **Get current**
  - Look back: this week's completions and the overdue tasks. Done when nothing is overdue.
  - Waiting: the Waiting view's tasks. Always done.
  - Projects: the project walk. Done when no project in the walk is due for review ("Review interval per project") and none is without a next action.
  - Look ahead: the next seven days. Always done.
- **Get creative**
  - Someday: always done.

Steps SHALL be computed from local rows and work offline. A task captured during the review SHALL make Get clear not done again until it is processed.

#### Scenario: Inbox step
- **WHEN** the Inbox holds three open tasks
- **THEN** Get clear lists them with the usual row actions, shows "3 to process" and offers to open the Inbox; it reads as done once the three are moved, completed or trashed

#### Scenario: Overdue step
- **WHEN** two tasks are overdue
- **THEN** Look back shows this week's completed count and the two tasks; completing one with `c` or giving it a new date removes it from the step

#### Scenario: A capture during the sweep
- **WHEN** Get clear is done and the user adds "Call the dentist" in Mind sweep
- **THEN** the task is in the Inbox and Get clear shows "1 to process" again

#### Scenario: Waiting step
- **WHEN** two tasks are assigned to Ana and one is blocked
- **THEN** Waiting lists the three tasks grouped as the Waiting view groups them, and opening one shows its comments so the user can follow up

#### Scenario: Projects step with a monthly project
- **WHEN** every project was reviewed this week except "Car", which is reviewed every month and was last reviewed 12 days ago
- **THEN** the Projects step reads as done

#### Scenario: Notes step
- **WHEN** twelve notes are due and the person decided on five today in Resurface
- **THEN** the Notes step offers the seven others one at a time and reads as done once they are decided

### Requirement: Finishing a review
"Finish review" SHALL write `completed_at` on the user's `review` entity (id `me`, personal scope) through the operation log. The Daily check SHALL write `daily_at`, `focus_date` and `focus` on the same entity, the Monthly look SHALL write `monthly_at`, and Close the day SHALL write `closed_at` and `tomorrow_note`. The entity SHALL sync to every device of the user, SHALL be written offline through the outbox, and SHALL converge per field by last-writer-wins, so the latest finish of each rhythm wins. Its times and focus are not user-written content and are never encrypted; `tomorrow_note` is content and follows the end-to-end encryption rules. The entity SHALL be included in the JSON export and SHALL derive no activity event.

#### Scenario: Finish on one device
- **WHEN** the user finishes a review on the laptop and later opens the phone
- **THEN** both show the same "Last review" time after sync

#### Scenario: Two finishes offline
- **WHEN** two devices finish a review while offline, then sync
- **THEN** every device shows the later of the two times

#### Scenario: Daily and weekly on different devices
- **WHEN** the phone finishes the Daily check and the laptop finishes the weekly review, both offline, then sync
- **THEN** both times are kept on every device

#### Scenario: Older server
- **WHEN** the device syncs with a server that does not know the `review` entity or one of its fields
- **THEN** the op is rejected as unknown, the device keeps its local value, and nothing else is affected

#### Scenario: Encrypted account's note
- **WHEN** an encrypted account closes the day with the note "Call the bank"
- **THEN** the operation that leaves the device carries ciphertext for `tomorrow_note`, the close time is plaintext, and the user's other device shows the note decrypted

### Requirement: Review screen and sidebar marker
The web app SHALL show Review at `/review`, reachable from the sidebar and by `g` then `r`. Review SHALL show one step at a time as a guided sequence. A progress indicator above the step SHALL show the seven steps in order as circles, each step marked done or current; every step in the indicator SHALL open that step directly, its target SHALL be at least 44 × 44 px on a touch screen, and the indicator SHALL fit a 375 px wide screen without horizontal scrolling. The indicator SHALL draw no phase names and no counts on its circles; each step's accessible name SHALL carry its phase and what is left. The current step SHALL be shown in one card with a short explanation of what is left, its content and its main action, without an icon tile, a visible position line, a status badge or, from 640 px where the stepper names the step, a title row (below 640 px the title is one line at the body size); its title, position and phase ("Step 3 of 7 · Get current") SHALL be available to assistive technology. Back and Next buttons in the card's footer, as in Close the day, SHALL move to the previous and next step, `[` and `]` SHALL do the same, and on the last step Next SHALL be "Finish review". The page header SHALL hold no "Finish review" of its own and no line on when the last review was (the sidebar entry says it). Moving to a step SHALL move focus to its title. Lists inside a step SHALL use the list shortcuts, and the project walk SHALL use its card keys. The Monthly look SHALL be in the header's menu. The sidebar entry SHALL show when the last review was and the markers of the Rhythm markers requirement. The screen SHALL open on the first step that is not done, unless its address names a step (`/review/projects`). The address SHALL follow the current step without adding a history entry, so Back from a page opened in a step returns to that step. The screen only reads local rows and writes through the op log, so it works offline and follows changes from other devices as they sync.

#### Scenario: Review due
- **WHEN** the last review was finished nine days ago
- **THEN** the sidebar's Review entry carries a "due" marker and a text alternative, and opening it starts on the first unfinished step

#### Scenario: Keyboard path
- **WHEN** the user presses `g` then `r`, presses `]` until the Projects step is shown, and presses `q`
- **THEN** Review opens, each `]` shows the next step with focus on its title, the project walk shows its first card, and quick add opens scoped to that project

#### Scenario: Jump from the progress indicator
- **WHEN** the user is on the Inbox step and selects the Someday step in the progress indicator
- **THEN** the Someday step's card is shown, a screen reader hears "Step 7 of 7 · Get creative", the indicator marks it current, and focus moves to the step's title

#### Scenario: Phone width
- **WHEN** Review is shown on a 375 px wide touch screen
- **THEN** all seven steps are visible in the progress indicator without horizontal scrolling, each with a 44 px target, no phase name or count badge is drawn, and Back and Next are reachable below the step

#### Scenario: Everything done
- **WHEN** every step is done
- **THEN** the screen says so in a card that holds "Finish review" as its primary action, the last step's Next is "Finish review", the page header has none, and finishing shows the time and returns focus to the current step's title

#### Scenario: Back to the step
- **WHEN** the user is on the Projects step, opens a project from the walk, and presses the browser's Back
- **THEN** Review shows the Projects step again, its address is `/review/projects`, and moving between steps added no history entries

### Requirement: Mind sweep
The Mind sweep step SHALL show a short list of trigger prompts in the interface language (for example "Calls to return", "Things at home to fix", "Promises to someone", "Money and paperwork") and a quick add that captures into the Inbox and keeps focus for the next entry. The prompts SHALL be fixed copy with no data of their own. Captures SHALL be ordinary task creations, offline-capable.

#### Scenario: Rapid capture
- **WHEN** the user types three tasks in a row in Mind sweep, pressing Enter after each
- **THEN** the three tasks are in the Inbox in that order and focus stays in the quick add

### Requirement: Project walk
The Projects step SHALL walk projects one at a time. The walk includes every live, unarchived project in which the user may edit tasks and that is due for review for the user ("Review interval per project"), ordered by the user's last review of it (never reviewed first, then oldest), then by the project's position.

The card SHALL show:
- the project's name
- the first lines of its notes, read-only, as its outcome
- its next action
- its counts of waiting and deferred tasks
- a stalled marker when stalled
- a "without a next action" marker
- when the user last reviewed it
- its review interval ("Every week", "Every 2 weeks", "Every month", "Every quarter")
- "In maintenance" when the project is in maintenance

The keys SHALL be:

| Key | Action | Advances |
| --- | --- | --- |
| `r` | mark the project reviewed by writing the user's personal review stamp for it | yes |
| `q` | open quick add scoped to the project, the same key as quick add everywhere; the new task becomes the next action when it qualifies, or one of the project's open tasks is chosen as its next action (open-loops "Choosing a next action among a project's open tasks") | no |
| Enter | open the project | no |
| `a` | archive the project, only where the user may archive it, through the ordinary op, undoable | yes |
| `e` | choose the review interval: every week, 2 weeks, month, quarter, or paused | no |
| `m` | put the project in maintenance or end it, only where the user may change the project's fields, undoable | no |
| `j` or Space | skip without marking | yes |
| `k` | go back | — |

The walk SHALL show "n of N". After the last card it SHALL show:
- a summary of what is still without a next action
- how many projects are not due yet and how many are paused, with "Review them too", which adds them to the end of this walk only

Every action SHALL be a visible button with its key, usable by touch at 360 px. A polite live region SHALL announce each card and each outcome.

#### Scenario: Add a next action, then mark reviewed
- **WHEN** the card for Garage shows "No next action", the user presses `q`, types "Buy shelf brackets", then presses `r`
- **THEN** the task is created in Garage, the card showed it as the next action before advancing, and Garage is stamped as reviewed now

#### Scenario: Resume on another device
- **WHEN** the user marks four of eleven projects reviewed on the laptop, then opens the review on the phone after sync
- **THEN** the phone's walk starts with the seven projects not reviewed in the last seven days

#### Scenario: Shared project the user cannot edit
- **WHEN** the user is a viewer of a shared project
- **THEN** that project is not in the walk

#### Scenario: Archive offline
- **WHEN** the user archives a project from the walk while offline
- **THEN** the project is archived locally at once, the walk advances, and the op is sent when the connection returns

#### Scenario: Only due projects
- **WHEN** the user has twelve projects, "Car" is reviewed every quarter and was reviewed a month ago, "Old ideas" is paused, and the other ten were last reviewed eight days ago
- **THEN** the walk shows "1 of 10", and after the last card reads "2 not due yet, 1 of them paused" with "Review them too"

#### Scenario: Change the interval from the card
- **WHEN** on the card for "Car" the user presses `e` and chooses "Every quarter", then presses `r`
- **THEN** the card shows "Every quarter", Car is stamped as reviewed, and it is not in the walk again until its quarter has passed

### Requirement: Personal review stamp per project
Marking a project reviewed SHALL write the time on the user's personal preferences for that project. These sync to the user's own devices and never to other members of a shared project, converge by last-writer-wins, and can be written offline. The stamp is not user-written content and is never encrypted. It SHALL be included in the JSON export and SHALL derive no activity event. A server that does not know the field SHALL reject the op as unknown, and the device SHALL keep its local value.

#### Scenario: Shared project reviewed by two members
- **WHEN** the user and Ana both review the shared project Household, the user on Monday and Ana on Thursday
- **THEN** each sees their own stamp, and Ana's review does not mark it reviewed for the user

#### Scenario: Two devices offline
- **WHEN** two devices of the user mark the same project reviewed while offline, then sync
- **THEN** every device shows the later of the two times

### Requirement: Someday step
The Someday step SHALL list the user's Someday tasks, oldest first. For each, `n` SHALL promote the task by clearing its start so it becomes actionable (the list's Someday toggle), `c` SHALL complete it, Delete SHALL trash it, and the usual row keys SHALL work. Each action SHALL be the operation the list writes for the same action.

#### Scenario: Promote a someday task
- **WHEN** the user presses `n` on "Learn to bake bread" in a project with no other open task
- **THEN** the task leaves Someday, becomes that project's next action, and appears in Next

### Requirement: Monthly look
The app SHALL offer a Monthly look at `/review/monthly`, reachable from the Review screen's menu, the Loop home and the command palette, with three steps:
- **Areas:** each live top-level project that has child projects or whose flow is Area (project-flow "Areas"), with its number of child projects and how many of them are without a next action or stalled; an area without child projects reads "Area" instead of the count.
- **Old someday:** Someday tasks created more than 90 days ago, with the Someday step's keys.
- **Trend:** the last four weeks' completed, created and slipped counts, with the definitions of Statistics.

"Finish monthly look" SHALL write its time on the user's `review` entity with the same sync, offline, export and convergence rules as the weekly review.

#### Scenario: Areas with stalled children
- **WHEN** the top-level project Home has four child projects, one stalled and one without a next action
- **THEN** Areas lists Home with "4 projects, 2 need attention", and opening it lists the two

#### Scenario: An area without sub-projects
- **WHEN** the top-level project Finances has the Area flow and no child projects
- **THEN** Areas lists Finances, reading "Area"

### Requirement: Rhythm markers
A rhythm SHALL be due as follows:
- the weekly review, when its last finish is more than seven days ago or never
- the Monthly look, when it is more than 30 days ago or never

Close the day is never due and carries no marker of its own. When the day was closed on the user's local date, the sidebar Review entry SHALL show "Day closed" in place of its "last review" text for the rest of that local day, unless a rhythm is due, in which case the due marker wins; the text alternative SHALL name both. The sidebar Review entry SHALL carry the weekly marker in every mode. In `companion` and `first` modes it SHALL also carry the monthly marker. The marker SHALL be one small dot in the accent colour, never a filled or coloured badge with text; its text alternative SHALL name each due rhythm and, for the weekly review, when the last one was ("Review due · last weekly review 9 days ago; the Monthly look is due"), and SHALL be the entry's tooltip and part of its accessible name. When no rhythm is due the entry SHALL carry no marker, and when the last review was SHALL be in its tooltip and accessible description. While Review is in the More group, the More row or heading SHALL carry the same dot with the same text, and the Review item inside the More menu SHALL show the text as its description. The marker is derived from the synced review row and local time, so it is correct offline and follows a finish on another device after sync; nothing is written for it.

#### Scenario: Lists only
- **WHEN** a user in `lists` mode has never done a Monthly look and finished the weekly review yesterday
- **THEN** the Review entry and the More row carry no marker, and hovering the Review item in the More menu reads "Last review yesterday"

#### Scenario: Open Loops first in the morning
- **WHEN** a user in `first` mode opens the app on a new day with the weekly review and the Monthly look done
- **THEN** no toast is shown, and the Review entry in More carries no marker

#### Scenario: Day closed in the evening
- **WHEN** no rhythm is due and the user closes the day at 18:42
- **THEN** the Review entry reads "Day closed" with the time in its text alternative until the local date changes, after which it shows the last review again

#### Scenario: Day closed while the weekly review is due
- **WHEN** the weekly review was finished nine days ago and the user closes the day
- **THEN** the Review entry keeps its "due" marker and its text alternative also says the day is closed

#### Scenario: Daily check done in the evening, app open after midnight
- **WHEN** a user in `first` mode with a day start of `04:00` opens the app at 00:30 on Thursday
- **THEN** the Review entry carries no daily marker at any hour, since there is no Daily check, and no toast is shown

#### Scenario: Due in Companion
- **WHEN** a user in `companion` mode last finished the weekly review nine days ago and the Monthly look 40 days ago
- **THEN** the Review entry inside More shows one dot, its tooltip and accessible description read "Review due · last weekly review 9 days ago; the Monthly look is due", the More row carries no dot, and finishing the review on another device removes the dot here after sync without a reload

### Requirement: Close the day is reachable
The app SHALL offer Close the day at `/review/close`, reachable in every mode from a row at the end of the Today list, from the Loop home's Review move, from the command palette and by `g` then `Shift+D`. The row at the end of Today SHALL add no row above the list's first item and SHALL read "Day closed, <time>" after a close on the user's local date. Opening the screen SHALL need no connection; it reads local rows only.

#### Scenario: From the end of Today
- **WHEN** Today lists five tasks and the user moves past the last row and activates "Close the day"
- **THEN** the Close the day screen opens on its first step with focus on the step's title

#### Scenario: Keyboard path
- **WHEN** focus is not in a text field and the user presses `g` then `Shift+D`
- **THEN** the Close the day screen opens, and the cheat sheet lists the shortcut under "Go to a view"

#### Scenario: Already closed today
- **WHEN** the day was closed at 18:42 on this device's local date
- **THEN** the row at the end of Today reads "Day closed, 18:42" and still opens the screen, so a second close is possible

### Requirement: Close the day steps
Close the day SHALL be a guided sequence of three steps: Done, What moves, and Tomorrow's first thing.
- A progress indicator SHALL fit 360 px. It SHALL be the weekly review's: a numbered circle and the name of each step, the current one filled, without a phase row. A step passed SHALL be drawn and spoken alike: done with a check, except What moves, drawn with an arrow and spoken as decided, not moved yet.
- One step SHALL be shown at a time in the weekly review's step card: its content, then Back at the start of the card's footer and Next at its end. The card SHALL have no icon, no visible position and, from 640 px where the stepper names the step, no title row; the position ("Step 1 of 3") and the title SHALL be spoken, and below 640 px the title SHALL be one line at the body size.
- `[` and `]` SHALL move between steps, and focus SHALL move to each step's title.
- "Close the day" SHALL be offered on every step: as a secondary action before Next on the first two steps and as the primary action on the last. The same actions SHALL be offered at every width; the footer may wrap between actions but never inside a label. Closing from an earlier step SHALL apply every decision made so far, and the default for any task not decided.
- Every step SHALL work offline from local rows.

The day being closed SHALL be the user's logical today at the moment the screen opened. It SHALL stay that day until the screen is left, whatever the clock does meanwhile. The figures, the tasks offered, the meaning of "Tomorrow", the carry-over record and the close all refer to it.

#### Scenario: Walk the three steps
- **WHEN** the user opens Close the day and presses `]` twice
- **THEN** the screen shows What moves, then Tomorrow's first thing with the third dot of the progress indicator current, the primary action reads "Close the day", and each move puts focus on the step's title

#### Scenario: One family with the weekly review
- **WHEN** the user opens Close the day on its first step
- **THEN** the stepper shows three numbered circles named What got done, What moves and Tomorrow's first thing, a screen reader hears "Step 1 of 3" and "What got done", and Next is in the card's footer as in the weekly review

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

### Requirement: Carry-over is one batch
"Close the day" SHALL write the carry-over decisions, tomorrow's first thing and the close as ONE batch of ordinary operations (due date, Someday, completion, the focus fields and the `review` fields) through the same path as bulk actions:
- every change shows at once;
- the batch is queued while offline;
- it syncs as per-field operations converging by last-writer-wins per entity and field;
- it is undone in one step from the toast or `Ctrl`/`⌘`+`Z`, with a field changed since skipped and its task named.

Keep writes nothing. Leaving the screen before closing SHALL write nothing. Until the day is closed, the progress indicator SHALL show What moves as decided but not yet moved, never as tasks left.

#### Scenario: Apply offline
- **WHEN** the device is offline and the user closes the day with four carry-overs
- **THEN** the four tasks are rescheduled locally at once and the operations reach the user's other devices after the next sync

#### Scenario: Concurrent edit converges
- **WHEN** the batch moves a task to tomorrow while the phone renames it offline, and both sync
- **THEN** every device shows the task due tomorrow with the new title

#### Scenario: Undo after a later change
- **WHEN** the user closes the day carrying over five tasks, gives one of them a date by hand, then activates Undo
- **THEN** the four others return to their previous dates, the hand-edited one is left alone and named in the toast, and the day is open again

#### Scenario: Past Carry over
- **WHEN** the user moves on to Tomorrow's first thing after What moves
- **THEN** the What moves dot shows it is decided, no task has moved yet, and no count of tasks left is shown

#### Scenario: Leave without closing
- **WHEN** the user decides three rows and leaves the screen with Esc
- **THEN** nothing is written and the three tasks are still in Today

### Requirement: Closing the day
"Close the day" SHALL write, in the batch of "Carry-over is one batch", on the user's `review` entity through the operation log:
- the time as `closed_at`;
- the day being closed as `closed_day` (`YYYY-MM-DD`);
- the note (one line, trimmed, empty allowed) as `tomorrow_note`;
- the carry-over record.

It SHALL then show the Done for today state and a toast naming the close with Undo. Undo SHALL do what Reopen the day does, in one step, and restore the focus from the record. The last step SHALL show, while a note is typed, a preview of where it will appear ("Tomorrow your Daily check starts with: …"). Closing a day that is already closed SHALL be allowed and write a newer time and note. The stamp and the day are not content. The note is user-written content and SHALL be encrypted for an encrypted account.

#### Scenario: Close with a note
- **WHEN** the user types "Start with the invoice" and activates Close the day
- **THEN** the review row carries the time, the day and the note, Done for today is shown, "Back to Today" shows Today with "Day closed" at its end, and the laptop shows the same after sync

#### Scenario: Close again
- **WHEN** the day was closed at 18:00 and the user closes it again at 21:10 with a new note
- **THEN** the row carries 21:10 and the new note, and the Daily check shows the new note the next morning

#### Scenario: Undo does not reopen the day
- **WHEN** the user closed the day, then edited another task's title and pressed `Ctrl`/`⌘`+`Z` once
- **THEN** only the title edit is undone and the day stays closed; a second `Ctrl`/`⌘`+`Z` undoes the whole close

#### Scenario: Note preview
- **WHEN** the user types "Call Ana first" on the last step
- **THEN** the step shows "Tomorrow your Daily check starts with: “Call Ana first”"

#### Scenario: Undo the whole close
- **WHEN** the user closed the day moving three tasks to tomorrow and activates Undo on the toast
- **THEN** the three tasks are in Today again, the row at the end of Today reads "Close the day", and the note is kept for the next close

### Requirement: Close record syncs and converges
`closed_at`, `closed_day` and `tomorrow_note` SHALL sync to the user's devices only, be written offline through the outbox, and converge per field by last-writer-wins. All three SHALL be in the JSON export and derive no activity event. A server that does not know a field SHALL reject that op as unknown while the device keeps its local value; a device that has no `closed_day` for a close SHALL take the logical day of `closed_at` as the day closed.

#### Scenario: Two closes offline
- **WHEN** the phone closes the day at 18:00 with the note "Call Ana" and the laptop at 18:30 with no note, both offline, then sync
- **THEN** every device holds 18:30 as the close and the empty note, each field by its own latest write

#### Scenario: Older server
- **WHEN** the device syncs with a server that does not know `closed_at`, `closed_day` or `tomorrow_note`
- **THEN** those ops are rejected as unknown, the device keeps its local values, and the carry-over ops still sync

#### Scenario: Close from an older version
- **WHEN** a close was written by a version that did not store `closed_day`
- **THEN** every device treats the logical day of its `closed_at` as the day closed

### Requirement: Reopen the day
Until the user's logical day ends, a day closed on that logical day SHALL be reopenable from the "Day closed" row at the end of Today and from the Close the day screen with "Reopen the day". Carrying over SHALL record on the user's `review` entity, in the additive field `carry_over`, the logical date and, for each task a batch changed, the task, the field and its value before and after the batch; a further batch of the same date SHALL add its items to the record. Reopening SHALL write, as ONE batch of ordinary operations undone in one step from its toast or `Ctrl`/`⌘`+`Z`: each recorded field back to its value before, unless the field no longer holds the value the batch wrote, in which case it is left alone and the task is named in the toast; `closed_at` cleared (0, as for a day never closed), `closed_day` cleared and `carry_over` emptied; `tomorrow_note` kept, so a later close starts from it. After the logical day ends, or when nothing was closed on it, Reopen SHALL not be offered. Reopening SHALL work offline through the outbox, and every field SHALL converge by last-writer-wins like any other edit. `carry_over` holds task ids, field names and dates, never user-written text, so it is not encrypted for an encrypted account; it is in the JSON export and derives no activity event.

#### Scenario: Reopen after the toast is gone
- **WHEN** the user closed the day at 18:30, moving four tasks to tomorrow, and at 20:00 activates "Reopen the day" on the row at the end of Today
- **THEN** the four tasks are due today again, the row reads "Close the day", the toast reads "Day reopened, 4 tasks back in Today" with Undo, and the line for tomorrow is still filled in when Close the day is opened again

#### Scenario: A task changed since the close
- **WHEN** the carry-over moved five tasks to tomorrow, the user then gave one of them Friday by hand, and reopens the day
- **THEN** four tasks return to today, the one due Friday stays on Friday, and the toast names it

#### Scenario: Reopen on another device
- **WHEN** the laptop closed the day and the phone, after syncing, reopens it while offline
- **THEN** the phone shows the tasks back in Today at once, and after both sync every device shows the day open and the tasks due today

#### Scenario: Next morning
- **WHEN** the day was closed yesterday and the user opens Today after the day start
- **THEN** no Reopen is offered for yesterday, and the row offers "Close the day" for the new day

#### Scenario: Older server
- **WHEN** the device syncs with a server that does not know `carry_over`
- **THEN** that op is rejected as unknown, the device keeps its local value, the carry-over and reopen task ops still sync, and Reopen on another device restores only the close stamp and says that the tasks stay where they are

#### Scenario: Two batches in one evening
- **WHEN** the user carried over three tasks, went back, moved a kept task to Friday, closed the day and then reopens it
- **THEN** all four tasks are back in Today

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

### Requirement: Review interval per project
Each user SHALL be able to give each project a review interval: every week, every 2 weeks, every month, every quarter, or paused. It SHALL be stored as the additive field `review_every` on the user's personal preferences for that project, with the values `week`, `2weeks`, `month`, `quarter` and `paused`.

Reading rules:
- An empty, missing or unknown value SHALL read as `week`, and the client SHALL keep the stored value unchanged.

Sync and storage:
- The field SHALL sync to the user's own devices and never to other members of a shared project.
- It SHALL be written offline and converge by last-writer-wins.
- It is not user-written content and is never encrypted.
- It SHALL be included in the JSON export and SHALL derive no activity event.

A project SHALL be due for review for the user when:
- it was never reviewed by the user, or
- the user's logical today is on or after the review date: the logical day of the user's last review stamp, plus 7 days (week), 14 days (2 weeks), one calendar month (month) or three calendar months (quarter). A month added to a day that the target month lacks SHALL land on that month's last day.

A paused project SHALL never be due.

Due-ness SHALL be computed on the device from the synced stamp and interval, with no write. The interval SHALL be changeable from the walk card and from a "Review every…" submenu in the project menu. In `lists` mode the menu item SHALL be shown only when a value other than the default is stored. Changing it SHALL write one operation and offer Undo.

#### Scenario: Monthly review date
- **WHEN** "Car" is reviewed every month and the user last reviewed it on 31 January
- **THEN** it is due from the last day of February in the user's logical days, offline too

#### Scenario: Shared project, personal rhythm
- **WHEN** the user sets the shared project "Household" to every month and Ana keeps it weekly
- **THEN** Household is due for Ana every week and for the user every month, and neither choice reaches the other's devices

#### Scenario: Two devices offline
- **WHEN** the phone sets "Car" to every quarter and the laptop sets it to paused, both offline, and both sync
- **THEN** every device of the user shows the value written with the greater timestamp

#### Scenario: Older server
- **WHEN** the device syncs with a server that does not know `review_every`
- **THEN** the op is rejected as unknown, the device keeps its local value, and the walk on this device uses it

### Requirement: Focus style
The user SHALL choose today's focus style, **Three tasks** (default) or **Bento**, stored as the synced additive preference `user_prefs.focus_style` (`bento`; empty or unknown reads as Three tasks and is not rewritten), from Settings › Account › How you work ("Daily focus"). Three tasks SHALL let `f` and the task menus put up to three tasks in today's focus. The preference SHALL be written offline, converge by last-writer-wins and sync to the user's own devices only. Switching style SHALL write nothing to the focus.

#### Scenario: Default unchanged
- **WHEN** a user who never chose a style opens Today
- **THEN** `f` toggles up to three of the day's tasks into the focus, which Today lists first

#### Scenario: Chosen on one device
- **WHEN** the user chooses Bento in How you work on the laptop, offline, and later syncs
- **THEN** the phone's `f` and Put in a slot place tasks in slots after its next sync

#### Scenario: Switching keeps the focus
- **WHEN** three tasks are in today's focus in Three tasks style and the user switches to Bento
- **THEN** the same three tasks are shown in slots by their estimates, and no operation is written

### Requirement: Bento slots
In Bento style today's focus SHALL be three slots, Large, Medium and Small, each holding at most one task. A task's suggested slot SHALL follow its estimate: Small up to 30 minutes, Medium 31 to 89, Large 90 or more. `f` on a focused task SHALL remove it; on an estimated task it SHALL put the task in its suggested slot when free, and otherwise refuse with a message naming the slot's task and offering Choose a slot; on an unestimated task it SHALL open a menu of the free slots and Set estimate…, offered only when the user may edit the task. Choosing a slot SHALL write only the user's `review` row: the plain id list `focus` in display order, the additive field `focus_slots` (`L:<id>,M:<id>,S:<id>`) and `focus_date`, as one batch with Undo. Reading SHALL write nothing: a `focus_slots` entry counts only for an id in `focus`, and an id in `focus` without one takes its suggested slot when free, else the first free slot, else is listed after the slots as Not sized. The fields are not content, are written offline, converge per field by last-writer-wins and sync to the user's own devices only; completed or deleted tasks drop out of the focus without a write.

#### Scenario: Placed by estimate
- **WHEN** Bento is on and the user presses `f` in Today on a 2-hour task, a 45-minute task and a 20-minute task
- **THEN** they fill Large, Medium and Small in that order, and Today on every device lists them first after sync

#### Scenario: Slot taken
- **WHEN** Large holds "Write the report" and the user presses `f` on another 3-hour task
- **THEN** nothing is written, the message reads that Large holds "Write the report", and Choose a slot lists Medium and Small if free

#### Scenario: Unestimated task
- **WHEN** the user presses `f` on a task without an estimate and Medium is free
- **THEN** a menu offers Medium, any other free slot and Set estimate…, and choosing Medium puts the task there without changing its estimate

#### Scenario: Viewer of a shared project
- **WHEN** the user presses `f` on an unestimated task of a shared project they only view
- **THEN** the menu lists the free slots without Set estimate…, and the task can be put in a slot

#### Scenario: Older device writes the focus
- **WHEN** a device without Bento replaces today's focus with three other tasks while `focus_slots` still names the old ones
- **THEN** the Bento device shows the three new tasks in slots by their estimates, with no write until the user changes a slot

#### Scenario: Older device reads the focus
- **WHEN** the user picks a Bento on the phone and opens a device that predates this change
- **THEN** the older device lists the same three tasks

#### Scenario: Offline
- **WHEN** the device is offline and the user fills the three slots
- **THEN** the slots show at once and the review row is uploaded on the next successful sync

### Requirement: Bento order
In Bento style the user SHALL choose an order, Frog (Large, Medium, Small; default) or Summit (Medium, Large, Small), stored as the synced additive preference `user_prefs.bento_order` (`summit`; empty or unknown reads as Frog and is not rewritten), from How you work, where it is shown only while Bento is chosen. Today's focus group and the Focus screen's first task SHALL follow the order, with Not sized tasks after the slots. Changing the order SHALL write only the preference, offline included, converging by last-writer-wins.

#### Scenario: Summit
- **WHEN** Bento holds a Large, a Medium and a Small task and the user chooses Summit
- **THEN** Today lists Medium, Large, Small first, and the Focus screen opens on the Medium task

#### Scenario: Frog by default
- **WHEN** a user turns Bento on and never chooses an order
- **THEN** the focus is listed Large, Medium, Small

#### Scenario: Not shown without Bento
- **WHEN** the style is Three tasks
- **THEN** How you work shows no Order row and the focus keeps the order it was picked in

### Requirement: Filling the focus by touch
Today's focus SHALL be fillable and emptiable without a keyboard. One task's Actions menu, the task panel's and task page's menu, the Focus screen's menu and the command palette SHALL offer Add to today’s focus (Three tasks) or Put in a slot (Bento) for an open task not in today's focus, and Remove from focus for a task in it, also for a task of a shared project the user only views. On Today, a row's revealed actions SHALL offer the same command, named with its key `f`. Put in a slot on an unestimated task SHALL open a slot picker; the Focus screen's Choose a task SHALL open a task picker listing open tasks not already in the focus, today's and overdue tasks first. These paths SHALL follow the same rules as `f`, and every change SHALL be one batch on the user's `review` row with Undo, written offline and converging like the focus written with `f`.

#### Scenario: Empty slot by touch
- **WHEN** Bento is on, Large is empty and the user chooses Put in a slot on an unestimated task at 390 px
- **THEN** the slot picker offers Large and the other free slots, and choosing Large puts the task there with Undo

#### Scenario: Three tasks by touch
- **WHEN** Three tasks is on and today's focus holds one task
- **THEN** Add to today’s focus in another task's menu adds it as the second focus task, listed under "Today’s focus" on Today

#### Scenario: Menu adds and removes
- **WHEN** the user opens a task's Actions menu and chooses Add to today’s focus, then opens it again
- **THEN** the task is in today's focus, the toast offers Undo, and the menu now offers Remove from focus

#### Scenario: Menu in Bento without an estimate
- **WHEN** Bento is on and the user chooses Put in a slot for a task without an estimate
- **THEN** the slot menu opens with the free slots, as for `f`

#### Scenario: Full
- **WHEN** the focus already holds three tasks and the user chooses Add to today’s focus on a fourth
- **THEN** nothing is written and a message says to take one out first

#### Scenario: From the row and the palette
- **WHEN** the pointer is over a Today row, or the user opens the command palette with a task selected
- **THEN** the row's actions offer Add to today’s focus with `f`, and the palette lists "Add “<title>” to today’s focus"; for a task in the focus both offer Remove

#### Scenario: Viewer
- **WHEN** the task belongs to a shared project the user only views
- **THEN** the menu still offers Add to today’s focus or Put in a slot, and the task joins the user's own focus

### Requirement: Time sectors in Look ahead
While time sectors are on (OpenSpec `time-sectors`), the Look ahead step SHALL also list two groups of open tasks below the next seven days: those whose sector is carried over, and those of Next week. Each row SHALL offer, as visible buttons and in the row's action menu, Keep this week, Next week, This month and Date…. The existing list keys SHALL keep their meaning, so `n` parks the task in Someday. No new shortcut SHALL be registered. Each action SHALL be one undoable batch written through the operation log, applied locally first and converging like any sector edit. The section SHALL not change whether the step is done. With the switch off, or with no such task, the section SHALL not be shown.

#### Scenario: Carried-over tasks in the review
- **WHEN** it is Sunday of week 45 with Monday weeks and two open tasks still have the sector `2026-W44`
- **THEN** Look ahead lists them under "Carried over", and choosing Next week on one sets it to `2026-W46` and removes it from the section

#### Scenario: Park from the review
- **WHEN** a carried-over row is selected and the user presses `n`
- **THEN** the task is parked in Someday with its sector cleared in the same batch, and it leaves the section

#### Scenario: Offline review
- **WHEN** the device is offline and the user chooses Keep this week on a carried-over task
- **THEN** the task moves to This week at once and the batch uploads on the next sync

#### Scenario: Switch off
- **WHEN** time sectors are off and tasks with sectors exist
- **THEN** Look ahead shows the next seven days only

### Requirement: Objectives in the weekly review
While objectives are on (OpenSpec `plan-objectives`), the Look ahead step SHALL show an Objectives section above the next seven days:
- this quarter's objectives, read-only;
- the planned week's objectives, with Add and edit under the limit;
- the open weekly objectives of the week before the planned week, each offering Carry (to the planned week), Done and Drop.

The planned week SHALL be next week when the review is opened on the last three days of the viewer's week (Friday to Sunday with Monday weeks), and this week otherwise, with a toggle to switch. In the first review whose local date falls in a new quarter, the previous quarter's open quarterly objectives SHALL be offered with Carry (to the current quarter), Done and Drop. Each action SHALL be one undoable batch written through the operation log, applied locally first and working offline. The section SHALL not change whether the step is done, the number of steps or the progress indicator.

#### Scenario: Sunday review plans next week
- **WHEN** objectives are on and the user opens the review on Sunday 2026-11-01 with Monday weeks
- **THEN** Look ahead shows this quarter's objectives, "Objectives for next week" (week 45) with Add, and week 44's open objectives with Carry, Done and Drop

#### Scenario: Carry one objective
- **WHEN** the user chooses Carry on week 44's open objective "Draft the talk"
- **THEN** its period becomes `2026-W45`, it moves to "Objectives for next week", and Undo puts it back

#### Scenario: New quarter
- **WHEN** the first review of January 2027 runs and Q4 2026 has two open objectives
- **THEN** both are offered with Carry to Q1 2027, Done and Drop, and once each is handled they are no longer offered

#### Scenario: Offline
- **WHEN** the device is offline and the user adds a weekly objective in the review
- **THEN** it appears in the section and in the Plan strip at once, and uploads on the next sync

#### Scenario: Switch off
- **WHEN** objectives are off
- **THEN** Look ahead shows no Objectives section and the step is unchanged

### Requirement: Tomorrow's first thing
The last step of Close the day SHALL list the tasks due on the day after the day being closed, including those the What moves step is moving there, in the order Today will list them, as a single-choice list with nothing chosen.
- Choosing one SHALL make it tomorrow's first thing.
- The one-line note for tomorrow SHALL stay under the list, and its preview SHALL say that Today starts with it tomorrow.

Closing SHALL write the first thing as that next day's focus:
- When the focus is not yet for that day, `focus_date` is the next logical date, `focus` is the task's id and `focus_slots` is empty.
- When `focus_date` already is that day, the task's id is put first and at most three ids are kept.

The carry-over record SHALL hold, under an optional `focus` key, the three focus fields as they were before, so Reopen the day and the close's Undo restore them. A reader that does not know the key SHALL ignore it.

Tomorrow's Today and the Focus screen SHALL start from that focus. The record holds task ids and dates only, never content. It works offline and converges per field by last-writer-wins.

#### Scenario: Pick the first thing
- **WHEN** the user picks "Send the invoice to Ana" on the last step and closes the day
- **THEN** the next morning Today lists it under "Today’s focus", and the Focus screen opened with `g` then `Shift+F` shows it

#### Scenario: A task moved there tonight
- **WHEN** the What moves step moves "Call the plumber" to tomorrow
- **THEN** the last step lists "Call the plumber" among tomorrow's tasks

#### Scenario: Nothing chosen
- **WHEN** the user closes the day without choosing a first thing
- **THEN** the focus fields are not written

#### Scenario: Undo restores the focus
- **WHEN** today's focus was two tasks, the user picked a first thing, closed the day and activates Undo on the toast
- **THEN** today's focus is the two tasks again and nothing is seeded for tomorrow

#### Scenario: An older client reopens
- **WHEN** a client that does not know the `focus` key reopens the day
- **THEN** the tasks and the close stamp are restored and tomorrow's focus stays seeded

### Requirement: Habits in the weekly review
While Habits is on and the user has at least one open habit, the weekly review's Look back step SHALL show a **Habits** section after the week's completions: each open habit with its thread for the review's week, its kept measure for that week and the week's check-in notes, newest first, computed on the device from local rows, offline too. A habit SHALL open its page from the section. While Habits is off or not decided, or with no open habit, the section SHALL not be shown. The section SHALL write nothing.

#### Scenario: A Friday review
- **WHEN** the user reviews the week in which Run was done three times with two notes and Read six of seven days
- **THEN** the Habits section shows both threads for the week, "3 of 3" and "6 of 7", and Run's two notes

#### Scenario: Habits off
- **WHEN** Habits is off
- **THEN** the review shows no Habits section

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

### Requirement: Today's focus on Today
Today SHALL list today's focus first, as a group "Today’s focus", in the stored order (in Bento style the order of the chosen Bento order), and a task in it SHALL not be listed again in Today's other groups. The group SHALL hold only live open tasks and SHALL be absent while the focus is empty. A repeating task or habit whose occurrence was completed, checked in or skipped today SHALL count as done for the focus: it leaves the group, and the day's summary counts it among the focus done, although its series stays open with its next date. In Today, `f` SHALL put the selected task in today's focus or take it out, by the rules of the focus style (three tasks, or a Bento slot by estimate, opening the slot picker for an unestimated task), with a toast and Undo; quick presses SHALL each act on the focus the press before wrote. While the day was closed the night before with a line for tomorrow, Today's header SHALL show "Yesterday’s line" with that line until the day is closed again. Today's count, its sidebar count and the icon badge SHALL not change with the focus. The focus is the user's `review` row: written offline, converging per field by last-writer-wins and synced to the user's own devices only.

#### Scenario: Pin with f
- **WHEN** Three tasks is the style and the user selects "Water the plants" in Today and presses `f`
- **THEN** "Water the plants" moves into "Today’s focus" at the top of Today, the toast offers Undo, and pressing `f` on it again takes it out

#### Scenario: Bento on Today
- **WHEN** Bento is the style and the user presses `f` on a 2-hour, a 45-minute and a 20-minute task in turn
- **THEN** they fill Large, Medium and Small, and Today lists them first as Large, Medium, Small

#### Scenario: Yesterday's line
- **WHEN** the user closed yesterday with the line "Start with the invoice"
- **THEN** Today's header shows "Yesterday’s line" and “Start with the invoice” until today is closed

#### Scenario: Pinned on another device
- **WHEN** the phone, offline, puts a task in today's focus and later syncs
- **THEN** the laptop's Today lists it under "Today’s focus" without a reload

#### Scenario: A habit checked in from the strip
- **WHEN** the habit "Stretch" (every 3 days) is in today's focus and the user checks it in from Today's Habits strip
- **THEN** "Stretch" leaves "Today’s focus", and no row is left whose checkbox would roll the series forward again

### Requirement: Edit notes during review

The Notes step SHALL offer the Resurface in-place note editor. Opening and closing the editor SHALL keep the review on the Notes step at the same note. While the current queue is mounted, the review's Notes count and done status SHALL reflect its remaining notes, including an edited note awaiting a decision. Review navigation shortcuts SHALL NOT advance the review while editing.

#### Scenario: Continue the review after an edit
- **WHEN** a person opens the Notes step with two due notes, edits the first and closes the editor
- **THEN** the step still shows two notes left, the first note is still shown with its changes and the Notes step remains current
- **WHEN** the person keeps that note
- **THEN** the second note shows and the count is one

#### Scenario: Read a long note during the review
- **WHEN** a note is too long to fit in the Notes step
- **THEN** its body scrolls independently of the title, decision controls and Back and Next footer, in both reading and editing modes
- **WHEN** the person advances to the next note
- **THEN** the new note starts at the top and a short note does not fill the available height
