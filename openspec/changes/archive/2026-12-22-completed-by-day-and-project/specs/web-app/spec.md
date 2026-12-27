## MODIFIED Requirements

### Requirement: Completed logbook
The Completed view SHALL list completed tasks newest first, grouped by the logical day of completion ("Today", "Yesterday", then weekday and date, with the year outside the current year), each group with its count in the group bar's pill, as in every list. It SHALL render the newest 100 and offer a keyboard-reachable "Show more" that renders the next 100, with no fixed cap. It SHALL be computed from local data, work offline and follow synced completions and reopenings.

Its display options SHALL offer Group by Day (the default), Day, then project, Week, Month, Project or None; an Order of Newest (the default) or Oldest first, which applies in every grouping; Show on rows with the same properties as every list, which the rows SHALL follow as they do on other lists; and the projects it is narrowed to, chosen with the Combobox with the Inbox among them; with none chosen it SHALL list every completion. Grouped by project, each project SHALL be one group, and the tasks without a project one group headed "No project" (a completed task is not in the Inbox, OpenSpec `project-organization` "Move to the Inbox"), in the order of its first completion in the chosen order, with its rows in that order. Grouped by week, each week SHALL start on the person's first day of the week and be headed "This week", "Last week", then "Week of" its first day; grouped by month, "This month", "Last month", then the month, with the year outside the current year; both by the logical day of completion. Grouped by None, the listed completions SHALL be one group without a heading. Grouped by Day, then project, each day SHALL be headed as by Day and hold one block per project (tasks without a project as "No project"), in the order of its first completion that day, each block headed by the project and drawn with the project’s colour on its inline-start edge; a native list, with one heading level, SHALL name the day in its first block’s heading. When the completions come from two or more projects, a row of chips, one per project and "No project", SHALL sit above the first group: each turns its project off or on as a toggle button, writing the same narrowing as the project list of the display options, every project on being no narrowing. A search field, opened from a Search button in the page header beside the display options, with only the project chips between the header and the first group, SHALL narrow the listed completions to those with every word of the search in the title or the notes, ignoring case and accents. Narrowing and search SHALL apply before the paging. The options SHALL be kept on the device, never synced; the search SHALL not be kept when the view is left. In this view a completed row SHALL show its check and a muted title without a strikethrough; other lists SHALL keep the strikethrough.

#### Scenario: Grouped by day
- **WHEN** the user completed two tasks today, one yesterday and one on Monday 2026-10-12, and today is Friday 2026-10-16
- **THEN** Completed shows "Today" with two tasks, "Yesterday" with one, then a heading for Monday 12 October with one

#### Scenario: Older history is reachable
- **WHEN** the user has 250 completed tasks and opens Completed
- **THEN** the newest 100 are listed with "Show more" naming 150 more, and pressing it twice lists all 250

#### Scenario: Offline and synced
- **WHEN** the device is offline, the user completes a task, and later another device's completion syncs in
- **THEN** each appears under its completion day without a reload, and reopening a task removes it from its group

#### Scenario: Completed after midnight with a day start
- **WHEN** the user's day start is `04:00` and a task was completed at 01:30 on Thursday 15 October
- **THEN** Completed lists it under Wednesday 14 October, and under "Today" while Wednesday is still the logical today

#### Scenario: A weekly review of two projects
- **WHEN** the user groups Completed by Project and chooses Work and the Inbox
- **THEN** it lists a Work group and a "No project" group, the one with the newest completion first, and no task of another project

#### Scenario: Search
- **WHEN** the user presses the header's Search button and types "cafe invoice" in its field
- **THEN** only completions with both words in the title or the notes are listed, a "Café invoice" among them, the Search button stays marked while the field holds text, and clearing the field lists every completion again

#### Scenario: The count of a day
- **WHEN** the user completed two tasks today
- **THEN** the Today bar shows "2" in its count pill after the label, and a screen reader hears "2 completed tasks"

#### Scenario: Readable done marker
- **WHEN** the user opens Completed
- **THEN** each row shows its check and a muted title without a strikethrough, while a project showing its completed tasks still strikes them through

#### Scenario: Kept on the device
- **WHEN** the user chooses Group by Project on one device and opens Completed on another
- **THEN** the other device shows its own choice, by day unless chosen there, and the first keeps Project after a reload, offline included

#### Scenario: A monthly review
- **WHEN** the user completed tasks on 2 and 14 October and on 30 September, today is 16 October 2026, and the user groups Completed by Month with Order Oldest
- **THEN** Completed shows "Last month" with the 30 September task, then "This month" with the 2 October task before the 14 October one

#### Scenario: Grouped by week
- **WHEN** the user's week starts on Monday, today is Friday 16 October 2026, and tasks were completed on Monday 12 October and on Sunday 11 October
- **THEN** grouped by Week, Completed shows "This week" with the first and "Last week" with the second

#### Scenario: Show on rows
- **WHEN** the user turns Project off in Completed's Show on rows
- **THEN** no completed row shows its project, the display button is marked, and other lists keep their own Show on rows

#### Scenario: Day, then project
- **WHEN** Completed is grouped by Day, then project, and today Ada completed two Work tasks and one Upkeep task
- **THEN** "Today" heads a Work block with a blue edge and its two tasks, then an Upkeep block with a green edge

#### Scenario: Turn a project off from its chip
- **WHEN** Ada taps the Work chip above the list
- **THEN** the Work tasks leave the list, the chip reads as not pressed, and the display options' project list shows the others chosen
