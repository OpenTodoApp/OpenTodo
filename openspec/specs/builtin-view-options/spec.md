# builtin-view-options Specification

## Purpose
Lets a person change how Today, Upcoming and the Inbox are laid out (row layout, grouping, order, direction and nested subtasks) from the same Display options panel as projects, labels and saved views. The choices are kept per view in synced personal preferences, Reset goes back to the default, and each view keeps what it means.

## Requirements

### Requirement: Display options on Today, Upcoming and the Inbox
Today, Upcoming and the Inbox SHALL offer the display panel of saved views (OpenSpec `custom-views` "Display panel") from a display button among the header's actions, and below 768 px in the phone bar's slot that project and label pages use. The panel SHALL show only these parts:
- **Today:** Rows (One line, Detailed); Group by: Time of day (default), Project, Deadline, Priority, Label or None; Order by: Due date (default), Priority, Created, Deadline, Title, Manual order or a sortable Number or Date custom field; the direction under More options (ascending by default); Completed tasks: Hide or Show (see "Completed tasks on Today"); Nest subtasks (off by default).
- **Upcoming:** Rows; Later days: Summarised (default) or In full (see "Calm Upcoming"); Order by with the same choices as Today, Manual order included; the direction; Completed tasks: Hide or Show (default); Nest subtasks. No Group by.
- **Inbox:** Rows; Group by: Section (default; the Inbox's own sections, read as None while it has none), None, Due date, Deadline, Priority or Label; Order by: Manual order (default), Priority, Due date, Created, Deadline or Title; the direction; Completed tasks: Hide or Show (default). No Nest subtasks, because the Inbox always shows subtasks under their parent.

Each of the three SHALL offer **Show on rows**, as a project page does (GitHub issue #2263), kept in its own synced preference. None of the three SHALL offer Layout. Completed tasks SHALL decide whether the list ends with its completed tasks (OpenSpec `task-list-presentation` "Completed tasks at the end of every list"). Today SHALL offer Manual order under every grouping, and Upcoming SHALL offer it too (see "Manual order of the day"). A stored order this build does not know SHALL read as the view's default. A choice SHALL apply at once. Rows SHALL show the account's row layout until the view has its own choice. Custom-field orders SHALL be matched and sorted as on a label page (OpenSpec `list-display-options` "Display options on project and label pages").

#### Scenario: Today's choices
- **WHEN** the user opens Display options on Today
- **THEN** Group by offers Time of day, Project, Deadline, Priority, Label and None with Time of day chosen, Order by offers Due date, Priority, Created, Deadline, Title and Manual order with Due date chosen, Completed tasks offers Hide and Show, and Nest subtasks is off

#### Scenario: Upcoming has no grouping
- **WHEN** the user opens Display options on Upcoming
- **THEN** the panel shows Rows, Later days with Summarised chosen, Order by with Manual order among its choices, More options, Completed tasks with Show chosen and Nest subtasks, and no Group by

#### Scenario: Inbox's choices
- **WHEN** the user opens Display options on the Inbox
- **THEN** Group by offers Section, None, Due date, Deadline, Priority and Label with Section chosen, Order by offers Manual order first, Completed tasks has Show chosen, and no Nest subtasks switch is shown

#### Scenario: Phone
- **WHEN** the user opens Today on a 375 px screen
- **THEN** the display button is in the bar's slots, and the panel opens as a bottom sheet

### Requirement: Defaults are each view as before
With every option at its default, Today, Upcoming and the Inbox SHALL list the same open tasks, in the same groups, in the same order, with the same rows as before these options existed, and SHALL end with their completed tasks in one folded group (OpenSpec `task-list-presentation` "Completed tasks at the end of every list"; Done today on Today). Opening a view or its panel SHALL write nothing.

#### Scenario: Existing account after the upgrade
- **WHEN** a user who had the app before this change opens Today, Upcoming and the Inbox
- **THEN** each shows the same open tasks in the same groups, order and rows as before, with a folded group of completed tasks at the end, and no operation is written

### Requirement: What each view keeps
Display options SHALL change how a view lays out its tasks and never which tasks it lists, except Completed tasks, which shows or hides the group of completed tasks at the end and changes no count. Each view's task count, its sidebar count, the icon badge and the day page's briefing SHALL be unchanged by them. The Today and Upcoming duration filter, Upcoming's query filter, leaving out tasks assigned to someone else, Show calendar events and Start with Today SHALL work as before under any option.

In Today, the chosen grouping SHALL lay out only the day's own tasks, which Time of day shows under Today, Morning, Afternoon and This Evening. **Earlier** SHALL stay the first group with its actions. **Blocked**, **Waiting for a slot** and **Done today** SHALL stay at the end, in that order, folded as before. The chosen order SHALL apply within Earlier, within each chosen group and within Blocked. Waiting for a slot SHALL keep its fill order, and Done today SHALL stay newest first. Grouping by Project, Deadline, Priority or Label SHALL use the headings and order of a saved view's grouping, listing each task once (a task with several labels under the first of them in label order). Under Group by Deadline, the group of passed deadlines SHALL be headed "Deadline passed" (OpenSpec `task-list-presentation` "Words for tasks that are late"). Under Group by Project, rows SHALL leave out the project their heading names. Under any grouping other than Time of day, a task's part of the day SHALL show on its row. Time of day's headings SHALL take day-part drops. Today under Project grouping SHALL take project drops as specified in OpenSpec manual-ordering. Manual order SHALL apply to the day's own groups under every grouping, and to the Today portion of Upcoming when Today is under Manual order. While it is selected, Earlier and Blocked SHALL use Today's default order.

The Today limit SHALL fill its slots as before, whatever the grouping and order: the same tasks hold the slots, and the lead line counts them the same way.

In Upcoming, one group per day SHALL stay. With Start with Today on and Today grouped by Deadline, Upcoming's Today portion SHALL list the day's own tasks as one Today group, so no deadline group repeats one of Upcoming's days. The chosen order SHALL apply within each day, Manual order included, and a drop on a day SHALL keep moving the task to that day.

In the Inbox, grouping and order SHALL apply to top-level tasks, each keeping its subtasks under it in their manual order. Process the Inbox SHALL keep its queue in the Inbox's manual order.

#### Scenario: Today by project
- **WHEN** Today holds a task due yesterday in "Home", two tasks due today in "Work" and one in "Home", and one blocked task, and the user chooses Group by Project
- **THEN** Today shows Earlier with the late task, then "Home" and "Work" with today's tasks under them, then Blocked folded, and Earlier still offers Move all to today

#### Scenario: Upcoming with Today grouped by deadline
- **WHEN** Start with Today is on, Today is grouped by Deadline and a task due today has its deadline tomorrow
- **THEN** Upcoming lists that task under one "Today" group and shows a single "Tomorrow", its own day group

#### Scenario: Order inside Earlier
- **WHEN** Today is ordered by priority, descending, and Earlier holds a priority-3 task due Monday and a priority-1 task due Tuesday
- **THEN** Earlier lists the priority-1 task first

#### Scenario: Slots do not move
- **WHEN** the Today limit is 3, Today holds five available tasks, and the user orders Today by title
- **THEN** the same three tasks hold the slots as before, listed by title, the other two stay in Waiting for a slot in fill order, and the lead line still reads "3 of 3"

#### Scenario: Upcoming by priority
- **WHEN** Thursday holds a priority-4 task at 09:00 and a priority-1 task with no time, and the user orders Upcoming by priority, descending
- **THEN** Thursday lists the priority-1 task first, and dragging a task onto Friday still moves it to Friday

#### Scenario: Inbox by priority
- **WHEN** the Inbox is grouped by priority and a priority-2 task has a priority-4 subtask
- **THEN** the subtask is listed under its parent in "Priority 2", indented

#### Scenario: Count unchanged
- **WHEN** the user groups Today by label
- **THEN** Today's sidebar count and the icon badge show the same number as before

#### Scenario: Today by deadline
- **WHEN** Today holds a task due yesterday, a task due today whose deadline passed on Monday, one due today with its deadline tomorrow, one due today without a deadline, and one blocked task, and the user chooses Group by Deadline
- **THEN** Today shows Earlier with the late task first, with its actions, then "Deadline passed", "Tomorrow" and "No deadline" with today's tasks under them, then Blocked folded, and Today's count is unchanged

### Requirement: Nest subtasks in Today and Upcoming
With Nest subtasks on, Today and Upcoming SHALL list a subtask under its parent when the parent is listed in the same group, indented one level per depth, with the collapse toggle, the per-device collapsed state and the Left and Right keys of a project's tree, and announced with its level as in a project. A subtask whose parent is not listed in that group SHALL stay a row of its own with the breadcrumb naming its parent. The chosen order SHALL apply to the group's top-level rows, and subtasks SHALL keep their manual order under their parent. With nesting off, both views SHALL list subtasks flat as before.

On the Today view itself, with nesting on, a task in one of the day's ordinary groups SHALL also show its eligible subtasks as context, at every depth: its eligible direct subtasks under it, and under each contextual row its own eligible subtasks. An eligible subtask SHALL be open, visible under the existing workspace, project, assignee and duration filters, outside Today membership, and either undated or scheduled only on future days. A parked Someday task SHALL keep its existing placement. Context rows SHALL follow the parent's tree and collapse state, and a contextual row with contextual rows under it SHALL have the same collapse toggle and per-device collapsed state. A task that is in Today itself SHALL keep its own row and SHALL never be listed under a contextual row. Earlier, Blocked, Waiting for a slot and Done today SHALL retain their existing contents. Upcoming SHALL keep its existing membership and nesting rules.

A contextual row SHALL show its own future date information when present, have a visually secondary title and be announced as a contextual subtask on keyboard focus. It SHALL support individual completion, opening and editing with the task's usual permissions. It SHALL be excluded from group and Today counts, time totals, slot membership, bulk selection, bulk rescheduling and Today-specific manual order while it is contextual. Showing context SHALL write no operation. The projection SHALL work offline and update when the existing task data and preferences change or sync. Individual edits SHALL use the usual task operations and convergence rules.

#### Scenario: Parent and child due today
- **WHEN** Nest subtasks is on, "Plan trip" and its subtask "Book flights" are both due today, and "Book flights" has a subtask "Compare prices" also due today
- **THEN** Today lists "Plan trip", then "Book flights" indented one level, then "Compare prices" indented two levels

#### Scenario: Parent in another group
- **WHEN** Nest subtasks is on, "Plan trip" is due yesterday and its subtask "Book flights" is due today
- **THEN** "Plan trip" is under Earlier and "Book flights" is under Today as its own row with the breadcrumb "Plan trip"

#### Scenario: Parent not in the view
- **WHEN** Nest subtasks is on and only the subtask "Compare prices" is due today
- **THEN** Today lists "Compare prices" once with its breadcrumb and does not list its parent

#### Scenario: Collapse
- **WHEN** the user selects "Plan trip" in Today with Nest subtasks on and presses Left
- **THEN** its subtasks are hidden on this device, and Today's count is unchanged

#### Scenario: Open undated and later steps

- **WHEN** a parent due today has an undated child, a child due Friday, a completed child and a child due yesterday, and nesting is on
- **THEN** the undated and Friday children appear once beneath the parent as contextual rows in manual sibling order, the Friday date appears on its row, the completed child is absent from the parent's tree and the overdue child follows Earlier's existing rules

#### Scenario: A child qualifies through another scheduling field

- **WHEN** a child is due Friday and its deadline or start brings it into Today already
- **THEN** regular Today grouping and nesting apply to the child and it is never shown twice

#### Scenario: A contextual child has its own child

- **WHEN** a Today parent has an undated child that has an undated child of its own
- **THEN** the grandchild appears as a contextual row under the child, indented two levels, and folding the child on this device hides it

#### Scenario: A grandchild due today

- **WHEN** a Today parent has an undated child whose own child is due today
- **THEN** the grandchild is a row of its own in Today with the breadcrumb naming the child, and is not listed again under it

#### Scenario: Toggle and scope

- **WHEN** the user turns Nest subtasks off or switches to Upcoming with Start with Today
- **THEN** the extra Today rows are absent and any future task that would already appear in Upcoming remains in its own day group

#### Scenario: Focus without bulk selection

- **WHEN** the user navigates to a contextual row by keyboard or uses Select all while viewing the expanded tree
- **THEN** the contextual row is individually actionable but is outside the bulk selection, with the same group count and time totals as before

#### Scenario: A child changes date offline

- **WHEN** the user opens a contextual child and sets its date to today offline
- **THEN** the one ordinary task row replaces the contextual row and the count follows normal Today membership, with the date change and result following the existing sync behavior

### Requirement: Reset
On Today, Upcoming and the Inbox, while any option differs from that view's default, the panel SHALL end with **Reset**, which puts every option of that view back to its default at once. The Reset button SHALL not be shown while the view is at its defaults. After Reset, focus SHALL move to the panel's first control. Reset SHALL change only the view it is used on. Reset on Today SHALL clear its saved manual order and its stored Completed tasks choice, and on Upcoming and the Inbox the stored Completed tasks choice, which then reads as shown. Reset SHALL be offered while completed tasks are hidden (on Today also while a manual order is saved), and SHALL not be offered for a stored choice that equals the default.

#### Scenario: Back to the default
- **WHEN** Today is grouped by project, ordered by title and nests subtasks, and the user chooses Reset
- **THEN** Today shows Time of day in due-date order with flat subtasks, Reset is no longer shown, and focus is on Rows

#### Scenario: Only this view
- **WHEN** both Today and the Inbox are ordered by priority and the user chooses Reset on Today
- **THEN** the Inbox stays ordered by priority

#### Scenario: Completed tasks back to the mode's default
- **WHEN** a user chose Completed tasks: Hide on Today and chooses Reset
- **THEN** Done today is shown again, the stored choice is empty, and Reset is no longer shown

#### Scenario: A stored choice equal to the default
- **WHEN** a user once hid Done today and showed it again, so the stored choice reads Show, and opens Display options on Today with every other option at its default
- **THEN** the panel shows Completed tasks: Show and no Reset

### Requirement: Built-in view options are stored per view and synced
Each view's options SHALL be stored in the user's personal preferences, separately for Today, Upcoming and the Inbox, as one operation per changed field written locally first. They SHALL work offline, follow the user to their own devices after sync, survive a restart and never reach other members of a shared project. Concurrent changes SHALL converge per field (last writer wins): a grouping changed on one device and an order changed on another SHALL both survive. A missing, empty, unknown or not-offered stored value SHALL read as that option's default and SHALL not be rewritten. A client that does not know these options SHALL show the views as before and keep the stored values. The values are settings, not content: they SHALL not be encrypted and SHALL be included in the export and restored by its import.

#### Scenario: Offline and synced
- **WHEN** the user groups Today by priority on the laptop while offline, then reconnects and opens Today on the phone
- **THEN** the laptop shows the grouping at once and the phone shows it after sync

#### Scenario: Two devices, two fields
- **WHEN** the laptop groups the Inbox by label offline while the phone orders the Inbox by title offline, and both sync
- **THEN** every device shows the Inbox grouped by label and ordered by title

#### Scenario: Value from a newer client
- **WHEN** a newer client stores a grouping on Today that this version does not know
- **THEN** this version shows Today by Time of day and leaves the stored value unchanged

#### Scenario: Not a project member's business
- **WHEN** Ana groups Today by project and Ben shares a project with her
- **THEN** Ben's Today is unchanged

### Requirement: Moving a task in the Inbox switches to manual order
In the Inbox shown in another order than Manual order ascending, dropping a dragged task among its rows, or moving it with Alt+Up, Alt+Down, Alt+Shift+Up or Alt+Shift+Down, SHALL first set the Inbox's order to Manual order ascending and then apply the move as in manual order. The grouping SHALL stay.

#### Scenario: Drag under a priority order
- **WHEN** the Inbox is ordered by priority and the user drags "Buy bulbs" below "Call plumber"
- **THEN** the Inbox's order becomes Manual order and "Buy bulbs" is placed after "Call plumber"

### Requirement: Calm Upcoming
Upcoming's display panel SHALL offer **Later days**: Summarised (the default) or In full. The choice is stored in the user's synced preferences for Upcoming, is written locally first, works offline and converges by last-writer-wins. An empty or unknown value reads as Summarised.

While Summarised is chosen:
- The first three days that have tasks SHALL be listed in full, as today.
- Every later day SHALL be a closed group bar showing the day, its task count and, in the faint tone and cut with an ellipsis, the titles of its first tasks.
- Activating a bar, or → or Enter on it, SHALL open that day in place, and ← SHALL close it again. Opening and closing are kept on the device only, like other collapsed groups.
- `j` and `k` SHALL move between visible rows and closed bars.
- Dropping a dragged task on a closed bar SHALL move the task to that day.
- A day's calendar events, when shown, SHALL count toward neither the three days nor the bar's count.

With either choice, every closed day bar in Upcoming that holds tasks SHALL read the same, whether the summary closed it or the user collapsed it (Today as one group or in its parts, and Tomorrow, included): the day, its task count and the faint, ellipsis-cut titles of its first tasks. A day with only calendar events SHALL keep its plain bar when closed.

Everything is presentation only: nothing is written by opening or closing a day.

#### Scenario: A full fortnight
- **WHEN** Upcoming holds tasks on twelve of the next fourteen days and Later days is Summarised
- **THEN** the first three of those days are listed in full, and each of the nine later days is one bar such as "Thu 19 Nov · 6 · Dentist, Pay rent, Call Ana…"

#### Scenario: Open a day
- **WHEN** the user moves to the bar of Thursday with `j` and presses Enter
- **THEN** Thursday's six tasks are listed under its bar, ← closes them again, and the other bars stay closed

#### Scenario: Everything in full
- **WHEN** the user chooses In full in Upcoming's display panel on the laptop
- **THEN** every day is listed in full there at once and on the phone after sync

#### Scenario: A day closed by hand
- **WHEN** the user collapses Tomorrow, which holds "Dentist", "Pay rent" and "Call Ana" and one more task, in Upcoming, or collapses any day while Later days is In full
- **THEN** its bar reads "Tomorrow · 4 · Dentist, Pay rent, Call Ana…", as a summarised day's bar does

#### Scenario: Drop on a closed day
- **WHEN** the user drags a task from Tomorrow onto the closed bar of Monday
- **THEN** the task is due Monday, Monday's count rises by one, and Undo puts it back

### Requirement: Explicit moves for contextual subtasks in Today

With Group by Project and Nest subtasks on in Today, a contextual subtask SHALL be draggable onto a regular Today task in an eligible group to change its parent. That drop SHALL append it under the target, retaining its dates. Where the target is in another editable project of the same sharing scope, the move SHALL also transfer the subtask and its subtree under the usual project-move rules. Both projects must be editable and the usual parent and cycle checks apply. Contextual rows SHALL be excluded from drop anchors and gap-based ordering.

For the same contextual drag, eligible displayed project groups SHALL offer a distinct **Make top-level for today** target. The target SHALL state the scheduling effect before release. Dropping there SHALL make the subtask a top-level task of the chosen project and set its Do on date to the user's logical today, keeping any existing time and time zone. The task SHALL join normal Today membership and slot handling. The current Today sort SHALL remain in effect. The ordinary project heading SHALL retain its existing behavior for regular rows.

Both operations SHALL have a keyboard-accessible equivalent in the row's Actions menu and use the same destination and permission checks. Each action SHALL work offline and apply as one undoable batch through the existing task operations. One Undo SHALL restore the prior parent, project, placement and any scheduling changes made by the action. The changes SHALL sync and converge per field as usual.

#### Scenario: Reparent without adding a date

- **WHEN** a user drags an undated contextual child onto another regular Today task in the same or another editable project of the same sharing scope
- **THEN** the task becomes a child of the target, keeps its date empty and still contributes no Today count or slot

#### Scenario: Move a future-dated child

- **WHEN** a user reparents a contextual child scheduled for Friday
- **THEN** its date remains Friday and one Undo restores its previous parent, project and position

#### Scenario: Reject a disallowed parent

- **WHEN** a user tries to drop a contextual child on its own descendant, on a task they cannot edit or into a different sharing scope as a subtask
- **THEN** the drop is refused and leaves the task, dates and ordering intact

#### Scenario: Promote and schedule explicitly

- **WHEN** a user drops a contextual subtask onto **Make top-level for today** in an eligible project group
- **THEN** it becomes a regular top-level task in the chosen project and is due today, its placement follows the current sort and slot availability, and one Undo restores its previous parent, project, position and original date or absence of date

### Requirement: Manual order of the day
Today and Upcoming SHALL share one personal day order: the existing synced `today_manual_order` list of the user's preferences (at most 500 task ids), so a task placed in Upcoming's Thursday keeps that place in Today on Thursday. Under Manual order, a group's tasks SHALL be listed with the placed ones in the stored order and the others after them in Due date order, so nothing moves until the user moves something.

A drag among the rows of one group, `Alt+Up` and `Alt+Down` (with Shift, to the first or last place of the group), Vim `Shift+K` and `Shift+J`, and Move up, Move down, Move to top and Move to bottom in the row menu SHALL place the task within its group and do nothing at the group's edge: in Today, within its part of the day, project, deadline, priority or label group; in Upcoming, within its day, and while day parts are on, within its part of that day. A move made while the page is shown in another order SHALL switch that page to Manual order in the same batch, keeping the displayed order of the other tasks.

A drop at a line between the rows of another group SHALL write that group's value and the place in one batch with one Undo:
- in Upcoming, on another day, the task's date as a drop on that day does; while day parts are on, beside a row of another part, that part;
- in Today grouped by Time of day, in another part, the part (`day_part` and `evening`), keeping any due time;
- in Today grouped by Project, as OpenSpec manual-ordering "Project-group drops in Today".

Under Deadline, Priority, Label or None, a drop SHALL stay within the task's group, so a drop never changes a deadline. A task with a due time SHALL not be dropped into the group of tasks with no part, since its time places it. Blocked, Waiting for a slot and Done today SHALL take no drop line, and Earlier SHALL take none either; a task dragged from Today's Earlier to a line of the day's own groups SHALL be planned for today as a drop on today's day group plans it (its date, keeping its time and zone; a task listed by a passed deadline keeps the deadline), with that group's part, in the same batch with one Undo (GitHub issue #3487). A drop on the heading of Today, Morning, Afternoon or This Evening SHALL write that part, with day parts on or off, and SHALL also plan a task from Earlier for today; a series whose today is already taken by one of its records SHALL be refused there as on a day. With Start with Today on, Upcoming's Today groups (Today, Morning, Afternoon, This Evening, and the groups of another grouping chosen for Today except Project) SHALL be part of the day order: under Upcoming's Manual order they SHALL list their tasks in the day order, and a line there SHALL write today's date for a task from another day and, in Today, Morning, Afternoon or This Evening, that group's part (GitHub issue #3429). A date or part changed any other way SHALL keep the task's place in the list. A move SHALL drop completed and deleted ids from the list. Each move SHALL be applied locally first, work offline and converge by last-writer-wins on the whole list, as a saved view's manual order does; a date or part in the same batch converges per field. Reset of Today's display options SHALL clear the list. Viewers of a shared project SHALL be able to order their own day, because the list is theirs, and SHALL not change a date or part by a drop.

#### Scenario: Rearranging tomorrow
- **WHEN** Upcoming is ordered by Manual order and the user drags "Call the bank" above "Gym" on Thursday
- **THEN** Thursday lists "Call the bank" before "Gym", and on Thursday Today lists them in that order too

#### Scenario: Onto another day at a line
- **WHEN** Upcoming is ordered by Due date and the user drags "Call Ada" from Wednesday to the line between "Gym" and "Shop" on Thursday
- **THEN** "Call Ada" is due Thursday and listed between them, Upcoming's order is Manual order, and one Undo puts back its date, its place and the order

#### Scenario: Into the evening
- **WHEN** Today is grouped by Time of day under Manual order and the user drags an untimed task between the two tasks under This Evening
- **THEN** the task is set to Evening and listed between them, and one Undo puts it back where it was with its part

#### Scenario: A date edited elsewhere
- **WHEN** a task placed on Thursday is moved to Friday from its When field
- **THEN** the day order is not written, and the task is listed on Friday by the rank it already had

#### Scenario: Keyboard at the edge
- **WHEN** the first task under Morning is selected in Today under Manual order and the user presses Alt+Up
- **THEN** nothing changes and no operation is queued

#### Scenario: Offline on two devices
- **WHEN** a phone and a laptop each reorder Today offline and then sync
- **THEN** both show the order written last, every task listed exactly once

#### Scenario: An older client
- **WHEN** Upcoming is ordered by Manual order and a client from before this change opens Upcoming
- **THEN** it shows Upcoming in Due date order and writes nothing

#### Scenario: Rearranging today in Upcoming
- **WHEN** Start with Today is on, Upcoming is ordered by Manual order and the user drags "Gym" above "Call the bank" in Upcoming's Today group
- **THEN** a drop line shows, Upcoming's Today lists "Gym" first, its date is unchanged, and Today under Manual order lists them in that order too

#### Scenario: From tomorrow into today in Upcoming
- **WHEN** Start with Today is on and the user drags "Call Ada" from Tomorrow to the line between two tasks of Upcoming's This Evening
- **THEN** "Call Ada" is due today in the evening and listed between them, and one Undo puts back its date, its part and its place

#### Scenario: A late task into the morning
- **WHEN** "Call the bank" was due yesterday, Today is grouped by Time of day, and the user drags it to the line under the first task of Morning
- **THEN** it is due today, set to Morning, listed there, and one Undo puts back its date, its part and the order

#### Scenario: A late task onto Today's heading
- **WHEN** day parts are off, "Call the bank" was due two days ago, and the user drops it on the Today heading
- **THEN** it is due today, and the toast says "Scheduled for today" with Undo

### Requirement: Completed tasks on Today
Today's Completed tasks SHALL be the Done today preference of OpenSpec `today-closed-list`: Show SHALL end Today with the Done today group, Hide SHALL remove it, and the panel SHALL read Show or Hide as that preference reads, Show until chosen, in every mode. Choosing SHALL write the preference as one synced operation, locally first, offline included; concurrent choices SHALL converge per field (last writer wins). The group SHALL list every task the user can see that was completed during the logical today, whatever its date, newest first, without deleted tasks and skipped occurrences; a recurring task SHALL be listed by its completed occurrence, never by the series' next occurrence. Completed tasks SHALL never count in Today's sidebar count, the icon badge, the Today limit, Select all or Close the day's carry-over.

#### Scenario: Show in Simple lists
- **WHEN** a user in "Simple lists" who never chose anything completes a task today, then chooses Completed tasks: Hide on Today
- **THEN** Today first ends with "Done today · 1", folded, then shows no such group, and the choice reaches the user's other devices after sync

#### Scenario: Any date
- **WHEN** today the user completed an overdue task, a task due today, an undated task and a task due next week, and one task yesterday
- **THEN** Done today lists the four of today, newest first, and not yesterday's

#### Scenario: Day start
- **WHEN** the day start is `04:00`, it is 02:00, and tasks were completed at 01:00 today and at 21:00 and 03:00 yesterday
- **THEN** Done today lists the 01:00 and 21:00 tasks

#### Scenario: Recurring task
- **WHEN** the user completes "Water the plants", due today and repeating every day
- **THEN** Done today lists the completed occurrence, and the series, now due tomorrow, is not in Today

#### Scenario: Counts
- **WHEN** Completed tasks is Show and Today holds two open tasks and one completed today
- **THEN** the sidebar's Today count and the icon badge show 2

### Requirement: First task per project on Anytime
Anytime SHALL offer "First task per project" in its page menu, checked while it is on. On, Anytime SHALL list the next action of every project (`method-views` "Actionable tasks and a project's next action"), grouped by context label with tasks without a context under "Anywhere", each group under the list group bar with its count and each row naming its project, with the list keys and shortcuts. Both modes SHALL share Anytime's header (its title, with no icon, and its menu) and its quick add. When some project is without a next action, one line above the list SHALL say how many, as a link; activating it SHALL list those projects after the next actions under "Without a next action", each with its name, an "Add next step" field that adds the project's next action (or chooses one of its open tasks) and its menu, and SHALL move the focus to the first project's field. A project leaves that list once it has a next action. Completing a next action SHALL replace it with the project's following one. A project kept out of Anytime (`project-organization` "Keep a project out of Anytime") SHALL have no row here: neither its next action nor, when it has none, the project itself in that line and list. Off, Anytime SHALL list its undated tasks as before. The choice SHALL be the address (`/anytime/first` on, `/anytime` off) and SHALL be remembered on the device, never synced, so the sidebar's Anytime opens the choice last made there; it adds no preference field. Everything is derived from local rows, so it works offline and follows changes from other devices as they sync, with no write.

#### Scenario: Turn it on
- **WHEN** the user opens Anytime and chooses First task per project in its menu
- **THEN** the address becomes `/anytime/first`, each project's next action is listed under its context, and the menu shows the choice checked

#### Scenario: Remembered on the device
- **WHEN** the user turned the option on and later chooses Anytime in the sidebar on the same device
- **THEN** Anytime opens with First task per project on, while another device opens Anytime as last chosen there

#### Scenario: Projects without a next action
- **WHEN** five projects have a next action and two projects have none
- **THEN** the line above the list reads "2 projects without a next action", and activating it lists the two projects under "Without a next action" with the focus in the first one's next-step field

#### Scenario: Add a next step from the list
- **WHEN** the user types "Buy seeds" in Garden's next-step field and presses Enter
- **THEN** "Buy seeds" is added to Garden as one op, Garden leaves the list, and the task is listed among the next actions

#### Scenario: One header in both modes
- **WHEN** the user turns First task per project on
- **THEN** the title stays "Anytime" with no icon, and the quick add stays under it

#### Scenario: Complete and continue
- **WHEN** the user completes "Measure wall" with `c` while First task per project is on
- **THEN** "Buy brackets", the project's following next action, takes its place

#### Scenario: Empty
- **WHEN** the user has no project
- **THEN** the empty state reads "No projects yet." with "Open Projects"

#### Scenario: A project kept out of Anytime
- **WHEN** "Shopping" is out of Anytime and First task per project is on
- **THEN** neither its first task nor "Shopping" itself is listed or counted, and the weekly review treats the project as before

### Requirement: Today grouped by assignee
Today's Group by SHALL offer **Assignee** after Label when at least one other person shares a project with the user, or while Today is grouped by it. Grouped by assignee, the day's own tasks SHALL use the headings and order of a saved view's assignee grouping ("You", each other person by name, "Other", "Unassigned"), each task once, with Earlier, Blocked, Waiting for a slot and Done today in their places as under every other chosen grouping. The headings SHALL take no drops; a move SHALL stay within its group and change only the day's own order. The choice SHALL be stored as `today_group_by` `assignee` in the user's preferences; a client that does not know it SHALL show Time of day without rewriting it.

#### Scenario: Today by assignee
- **WHEN** Today holds a task due yesterday, one due today assigned to the user and one due today without an assignee, and the user chooses Group by Assignee
- **THEN** Today shows Earlier with the late task, then "You" with the user's task, then "Unassigned" with the other

### Requirement: Today also shows a saved view

Today’s Display options SHALL offer **Also show**, with **Nothing** and every saved list view, stored for the account in `user_prefs.today_view`. With a view chosen, Today SHALL list the view’s open tasks in the view’s own order, in a group named after the view right under Today’s focus; a focus task SHALL stay in the focus, and a task the view lists SHALL leave Today’s other groups. A deleted view or a dashboard SHALL read as none. Upcoming’s Today portion SHALL leave the group out. The Today widget SHALL list the view’s tasks first and count them, the briefing SHALL count them as Today’s open tasks, and Close the day SHALL count them as planned, a task Today does not list by date staying as it is on What moves unless a decision is chosen for it.

#### Scenario: Picks without a date

- **WHEN** someone chooses the view “Picked today” (`@today`) under Also show and has an undated task labelled today
- **THEN** Today shows a “Picked today” group under the focus with that task, and the dated groups below

#### Scenario: Nothing

- **WHEN** Also show is Nothing
- **THEN** Today lists only the focus and its dated groups, as before

#### Scenario: The day counts the view

- **WHEN** Also show lists an undated task and Today lists one task due today
- **THEN** the Today widget and the briefing count two open tasks, and Close the day keeps the undated one unless moved

### Requirement: Completed tasks on Anytime, Someday, Assigned to me and places
Anytime, Someday, Assigned to me and the page of a place SHALL offer Completed tasks (Hide or Show, Show by default) in their Display options, deciding whether the list ends with its completed tasks (OpenSpec `task-list-presentation` "Completed tasks at the end of every list"). Their grouping and order SHALL stay fixed, and the panel SHALL offer neither. A place's panel SHALL offer nothing else, and one choice SHALL hold for every place. Each choice SHALL be stored in the user's personal preferences as one operation, written locally first, SHALL work offline and SHALL converge by the last writer (greater timestamp) after sync. While completed tasks are hidden the panel SHALL offer Reset.

#### Scenario: Hide them on Anytime
- **WHEN** the user chooses Completed tasks: Hide on Anytime, offline
- **THEN** the Completed group leaves Anytime at once, Someday still ends with its own, and after sync the user's phone shows Anytime without it

#### Scenario: One choice for places
- **WHEN** the user hides completed tasks on the place "Office" and opens the place "Garden centre"
- **THEN** neither shows a Completed group, and both panels read Hide

#### Scenario: Two devices
- **WHEN** the laptop hides completed tasks on Someday while the phone, later and also offline, shows them, and both sync
- **THEN** every device shows them

### Requirement: Display options on Anytime, Someday and Assigned to me
Anytime, Someday and Assigned to me SHALL offer the Display options panel of saved views (OpenSpec `custom-views` "Display panel") from a display button among the header's actions, and below 768 px in the phone bar's slot that project and label pages use, or as the Display options item of the phone menu. The panel SHALL offer only **Nest subtasks** (off by default) and, while Nest subtasks is on, **Reset**. It SHALL NOT offer Layout, Rows, Group by, Order by, More options, Completed tasks, Later days, Include sub-projects or Show on rows. A choice SHALL apply at once. Reset SHALL put Nest subtasks back to off and move focus to the panel's first control. The view's grouping by project and its fixed order SHALL stay unchanged by any option.

#### Scenario: Anytime's choices
- **WHEN** the user opens Display options on Anytime
- **THEN** the panel shows Nest subtasks off, no Group by, Order by, Rows, Show on rows or More options, and no Reset

#### Scenario: Toggle and Reset
- **WHEN** the user turns Nest subtasks on for Someday, then chooses Reset
- **THEN** the rows are flat again, the stored choice is empty, Reset disappears and focus is on the Nest subtasks switch

#### Scenario: Fixed grouping and order
- **WHEN** Nest subtasks is on in Assigned to me
- **THEN** tasks stay grouped by project in their due-date and priority order, with no Group by or Order by control

#### Scenario: Phone
- **WHEN** the user opens Anytime on a 375 px screen
- **THEN** Display options is in the bar's slot and its menu item opens the panel as a bottom sheet

### Requirement: Nest subtasks in Anytime, Someday and Assigned to me
With Nest subtasks on, Anytime, Someday and Assigned to me SHALL list a subtask under its parent when both are listed in the same project group, indented one level per depth, with the collapse toggle, the per-device collapsed state and the Left and Right keys of a project's tree, and announced with its level as in a project. The view's order SHALL apply to the group's top-level rows, and subtasks SHALL keep their manual order under their parent. A subtask whose parent is not listed in that group SHALL stay a row of its own with the breadcrumb naming its parent, and the parent SHALL not be added to the view. With nesting off, the views SHALL list subtasks flat as before, each naming its parent. The option SHALL change only how the rows are laid out and SHALL leave each view's task count, sidebar count, icon badge and membership unchanged.

#### Scenario: Parent and child in one project group
- **WHEN** Nest subtasks is on in Anytime and "Plan trip" and its subtask "Book flights" are both listed in "Home"
- **THEN** Anytime lists "Plan trip", then "Book flights" indented one level, and its group count is unchanged

#### Scenario: Parent not listed
- **WHEN** Nest subtasks is on in Someday and only the parked subtask "Book flights" is listed, while its parent "Plan trip" is not parked
- **THEN** Someday lists "Book flights" once as its own row with the breadcrumb "Plan trip" and does not list "Plan trip"

#### Scenario: View order and child order
- **WHEN** Nest subtasks is on in Assigned to me and two parents are listed by due date then priority, each with subtasks in manual order
- **THEN** the top-level rows follow the view's order and each parent lists its subtasks in their manual order

#### Scenario: Collapse on this device
- **WHEN** the user selects a parent with subtasks in Assigned to me with Nest subtasks on and presses Left
- **THEN** its subtasks are hidden on this device and the parent row says it is folded

#### Scenario: Off by default
- **WHEN** the user has never turned Nest subtasks on and opens Anytime, Someday or Assigned to me
- **THEN** every task is a flat row and a subtask with a listed parent is a separate row naming it

### Requirement: Options of Anytime, Someday and Assigned to me are stored per view and synced
Each view's Nest subtasks choice SHALL be stored in the user's personal preferences, separately for Anytime, Someday and Assigned to me, in the additive `user_prefs` fields `anytime_subtasks`, `someday_subtasks` and `assigned_subtasks` (`"nested"` or empty), as one operation per changed field written locally first. They SHALL work offline, follow the user to their own devices after sync, survive a restart and never reach other members of a shared project. Concurrent changes SHALL converge per field (last writer wins), so changing two views on two devices preserves both. A missing, empty, unknown or out-of-place stored value SHALL read as off and SHALL not be rewritten. A client that does not know these options SHALL show the views flat as before and keep the stored values. The values are settings, not content: they SHALL not be encrypted and SHALL be included in the export and restored by its import.

#### Scenario: Offline and synced
- **WHEN** the user turns on Nest subtasks on Anytime on the laptop while offline, then reconnects and opens Anytime on the phone
- **THEN** the laptop nests subtasks at once and the phone shows them nested after sync

#### Scenario: Two devices, two views
- **WHEN** the laptop turns on Nest subtasks on Anytime offline while the phone turns it on for Assigned to me offline, and both sync
- **THEN** every device nests subtasks on both views

#### Scenario: Value from a newer client
- **WHEN** a newer client stores an unknown value in `someday_subtasks`
- **THEN** this version shows Someday flat and leaves the stored value unchanged

#### Scenario: Not a project member's business
- **WHEN** Ana turns on Nest subtasks on Assigned to me and Ben shares a project with her
- **THEN** Ben's Assigned to me is unchanged
