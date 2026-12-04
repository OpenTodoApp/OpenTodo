## REMOVED Requirements

### Requirement: Daily check
**Reason**: The Daily check was a second Today: its briefing, its Earlier and Today groups and its Process the Inbox button are all on Today and the Inbox already. Its one own part, today's focus with `f`, moves into Today ("Today's focus on Today"), and the line written in Close the day is shown on Today.
**Migration**: `/review/daily` opens Today, `g Shift+R` is removed from the registry, the "Start your daily check" toast and the review menu's Daily check item are gone. The synced `review.daily_at` field stays in the schema and is no longer written; today's focus (`focus`, `focus_slots`, `focus_date`) is read and written as before, so no focus is lost.

## ADDED Requirements

### Requirement: Today's focus on Today
Today SHALL list today's focus first, as a group "Today’s focus", in the stored order (in Bento style the order of the chosen Bento order), and a task in it SHALL not be listed again in Today's other groups. The group SHALL hold only live open tasks and SHALL be absent while the focus is empty. In Today, `f` SHALL put the selected task in today's focus or take it out, by the rules of the focus style (three tasks, or a Bento slot by estimate, opening the slot picker for an unestimated task), with a toast and Undo; quick presses SHALL each act on the focus the press before wrote. While the day was closed the night before with a line for tomorrow, Today's header SHALL show "Yesterday’s line" with that line until the day is closed again. Today's count, its sidebar count and the icon badge SHALL not change with the focus. The focus is the user's `review` row: written offline, converging per field by last-writer-wins and synced to the user's own devices only.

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

## MODIFIED Requirements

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

### Requirement: Review screen and sidebar marker
The web app SHALL show Review at `/review`, reachable from the sidebar and by `g` then `r`. Review SHALL show one step at a time as a guided sequence. A progress indicator above the step SHALL show the three phases with their steps in order, each step marked done, current or with the count left; every step in the indicator SHALL open that step directly, and the indicator SHALL fit a 375 px wide screen without horizontal scrolling. The current step SHALL be shown in one card with its position and phase ("Step 3 of 7 · Get current"), its title, what is left, a short explanation, its content and its main action; the position SHALL also be available to assistive technology from the indicator. Back and Next buttons below the card SHALL move to the previous and next step, `[` and `]` SHALL do the same, and on the last step Next SHALL be "Finish review". Moving to a step SHALL move focus to its title. Lists inside a step SHALL use the list shortcuts, and the project walk SHALL use its card keys. The Monthly look SHALL be in the header's menu. The sidebar entry SHALL show when the last review was and the markers of the Rhythm markers requirement. The screen SHALL open on the first step that is not done. The screen only reads local rows and writes through the op log, so it works offline and follows changes from other devices as they sync.

#### Scenario: Review due
- **WHEN** the last review was finished nine days ago
- **THEN** the sidebar's Review entry carries a "due" marker and a text alternative, and opening it starts on the first unfinished step

#### Scenario: Keyboard path
- **WHEN** the user presses `g` then `r`, presses `]` until the Projects step is shown, and presses `q`
- **THEN** Review opens, each `]` shows the next step with focus on its title, the project walk shows its first card, and quick add opens scoped to that project

#### Scenario: Jump from the progress indicator
- **WHEN** the user is on the Inbox step and selects the Someday segment in the progress indicator
- **THEN** the Someday step's card is shown with "Step 7 of 7 · Get creative", the indicator marks it current, and focus moves to the step's title

#### Scenario: Phone width
- **WHEN** Review is shown on a 375 px wide screen
- **THEN** all seven steps and the three phase names are visible in the progress indicator without horizontal scrolling, and Back and Next are reachable below the step

#### Scenario: Everything done
- **WHEN** every step is done
- **THEN** the screen says so, "Finish review" is the primary action in the header and on the last step, and finishing shows the time and returns focus to the current step's title
