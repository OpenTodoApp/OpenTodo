## ADDED Requirements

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

## MODIFIED Requirements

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
