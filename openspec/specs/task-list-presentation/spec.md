# task-list-presentation Specification

## Purpose
Defines how a task reads in every list and board: one row anatomy, one metadata language, one group header, how empty groups behave, density, and the feedback a user gets when completing or undoing an action.

## Requirements

### Requirement: One row anatomy
Every task list (Inbox, Today, Upcoming, Anytime, Someday, Assigned, Completed, projects, labels, filters, saved filters, dashboards, Trash, Next, Waiting, the review screens, Close the day) SHALL render tasks with the same row: the checkbox at the row's 8 px inset, with nothing reserved before it on a fine pointer (the collapse chevron of a task with children hangs before the checkbox, over the inset and the page's gutter) and a 24 px lead before it on a coarse pointer, where the chevron's touch area needs the room, the time column (see "Time column"), the title with its marks beside it (the repeat mark and the counts: subtask progress, the notes marker, comments, attachments), the properties (see "Metadata language"), and a trailing group at the end of the row holding the origin. From 40 rem of row width the trailing group SHALL be one fixed width on every row of a list, with an origin or empty, so the right-hand column ends at the same place on every row whatever a row ends with; when no row of the list has an origin or an urgency score, decided once for the whole list, the trailing group SHALL take no width and the title SHALL have that room; an origin longer than the group ends with an ellipsis, its whole text in its accessible name and the task's details. The layout SHALL follow the width of the row itself, not of the screen. The title SHALL use the width the row leaves it, wrap onto a second line when it is longer, and end with an ellipsis after two lines; on a very wide row it SHALL wrap at a readable measure of about 100 characters (48 rem). While the title is cut, a pointer resting on it SHALL show the whole title in a tooltip; the open control is named by the whole title at all times, and the task panel shows it in full. No room SHALL be kept at the row's end for controls that only appear on hover or focus. From 40 rem of row width a row SHALL be one line, 40 px tall in the Comfortable density, its title ending with an ellipsis where it meets the column, the whole title in its tooltip and accessible name: the title on the left and the properties in a right-hand column of fixed slots, in this order: the project when the list shows projects, the labels, the estimate, the date with its time (the When slot, see "Time column"), and the assignee when the list holds shared tasks. At least 12 px SHALL separate the title and its marks from the column's first value. Each slot SHALL hold one kind of fact only, and the date slot SHALL end the column, so the dates of a list form its right edge. Every row of a list SHALL use the same slot widths, so each property lines up down the list. A slot that is empty on a row SHALL keep its width, and a slot that no row of the list uses SHALL take no width, decided once for the whole list from its rows, not from the rows in view. The slot widths SHALL be the same in the Comfortable and Compact densities. As the row narrows the column SHALL drop slots, never the date: under 56 rem the estimate and the assignee, and under 48 rem the labels when the list shows projects; the task panel shows every property. Facts the column does not hold (the start, the deadline when the time column does not hold it, blocked, the habit streak, field values, a parent's name, the sample mark) SHALL take a second line only when there are any. Under 40 rem of row width the properties and those facts SHALL form one metadata line under the title, except on a screen narrower than 768 px: there the row SHALL be its title at 14.5 px, on one line when it fits and on two when it is longer, ending with an ellipsis after two as on every other row, and one cell at its end, which is the date, else the deadline, else the assignee's avatar, else the project marker alone. That row SHALL be at least 44 px tall and grow by the title's second line only; its checkbox, time, marks, end cell, disclosure and grip SHALL stay on the title's first line at the same positions and sizes as on a one-line row; the project's and the assignee's names SHALL stay in the accessible text, and the other properties, the second line of facts and the counts SHALL be left to the task page. The checkbox SHALL sit at the same horizontal position in every flat view, in line with the start of the group bar's chevron, and at the same position plus indentation in tree views; one level of indentation SHALL be the checkbox's width and its gap, so a subtask's checkbox stands under its parent's title when the list has no time column; within one list every title SHALL start at the same horizontal position. The counts SHALL be in the page and read by assistive technology at all times, at the faint text colour (still meeting text contrast) until the pointer is over the row or focus is inside it, then at the muted colour; they are not a control and SHALL NOT add a touch or tab target. When a One line or Detailed row displays a project, the marker SHALL be its configured icon in its project colour, matching the sidebar symbol, or the project colour dot when no icon is set or the icon is unavailable. The marker SHALL be decorative.

#### Scenario: Same alignment across views
- **WHEN** the user moves between Today, the Inbox and a project without sections
- **THEN** the checkboxes of top-level tasks are at the same horizontal position in all three

#### Scenario: Titles align within a list
- **WHEN** Today lists a task due at 10:00 and a task with no time
- **THEN** both titles start at the same horizontal position, the first row's time in the column and the second row's column empty

#### Scenario: Single-line rows
- **WHEN** a task has no date, labels, estimate, subtasks, comments or attachments, or a list row is at least 40 rem wide and the task has only properties the column holds
- **THEN** its row is one line tall

#### Scenario: Counts on demand
- **WHEN** a task has 2 of 3 subtasks done and 3 comments
- **THEN** "2/3" and "3" are beside the title in the faint text colour, become the muted text colour while the pointer is over the row or its open control has focus, and a screen reader hears "2 of 3 subtasks completed" and "3 comments" either way

#### Scenario: Project at the row's end
- **WHEN** Upcoming lists a task of the project "Home renovation", which has a house icon, on a 1280 px screen
- **THEN** "Home renovation" is muted text with its configured icon in the project colour in the project cell of the right-hand column, aligned with the project of every other row, and on a 390 px screen a row with no date and no assignee ends with its icon alone, its name read by a screen reader

#### Scenario: Project in Detailed rows
- **WHEN** a Detailed row shows the project and the project has a configured icon
- **THEN** the icon and project name appear together in its metadata, and the icon adds no extra accessible name or control

#### Scenario: Project icon unavailable
- **WHEN** a task row shows a project whose icon is unset, unknown to this device, or not yet loaded
- **THEN** the row shows the project's colour dot in the same place, using the locally available project data without changing it

#### Scenario: Counts on a touch screen
- **WHEN** the same row is shown on a 1024 px tablet without hover
- **THEN** the counts are shown at low contrast, still readable, and no extra tap target exists

#### Scenario: One line on a phone
- **WHEN** Today lists "Call the plumber about the boiler", assigned to Mia Lang in the project "Home renovation", on a 390×844 phone
- **THEN** the row is one line 44 px tall, the title at 14.5 px is followed by Mia Lang's avatar at the row's end, the project and the counts are not on the row, and a screen reader still hears "Mia Lang"

#### Scenario: Two lines on a phone
- **WHEN** Today lists "Get three quotes for the kitchen" at 10:00 with priority 2 on a 360 px phone
- **THEN** the title reads in full on two lines, the row is 64 px tall, and the time, the checkbox, the priority mark, Show details and the grip are where they are on a one-line row, each touch target still at least 44 × 44 px

#### Scenario: A title longer than two lines on a phone
- **WHEN** the Inbox lists "Paint the fence along the garden path before the neighbours come over" on a 360 px phone
- **THEN** the row shows the title's first two lines ending with an ellipsis, and a screen reader hears the whole title as the row's name

#### Scenario: A long list of two-line rows on a phone
- **WHEN** the user presses End, or drags the scroll bar to its end, in a project of 2,000 tasks with long titles on a phone
- **THEN** the list reaches its last task, and swiping a two-line row, dragging it by its grip and completing it work as on a one-line row

#### Scenario: The date wins on a phone
- **WHEN** a task due two days ago with a label, an estimate and a project is listed in Today's Earlier group on a 390 px phone
- **THEN** its row ends with the date in the danger tone and shows no label, estimate or project

#### Scenario: A narrow list on a wide screen
- **WHEN** a list narrower than 40 rem is shown beside other content on a 1280 px screen
- **THEN** its rows keep the metadata line under the title

#### Scenario: A long title on a medium window
- **WHEN** the Inbox lists "Email cutting board company (Babylonian Woodworks) about the warped board and the replacement they promised" in a 960 px window with a mouse
- **THEN** the title runs to the row's right end on two lines with no empty area beside it, and the row's height is the same with the pointer over it

#### Scenario: A title longer than two lines
- **WHEN** a task's title needs four lines at the row's width
- **THEN** the row shows its first two lines ending with an ellipsis, resting the pointer on the title shows the whole title in a tooltip, and a screen reader hears the whole title as the row's name

#### Scenario: Properties on the first line
- **WHEN** a list row 60 rem wide holds a task due tomorrow whose title takes two lines
- **THEN** "Tomorrow" stands in the date cell on the title's first line, aligned with the dates of the one-line rows

#### Scenario: Columns line up with and without an origin
- **WHEN** a project list at 1280 or 768 px holds tasks imported from Todoist, a task from a GitHub issue, a task captured from a page, a Trello card and a task without an origin, each with a date and a label
- **THEN** every row's date slot starts at the same horizontal position and so does every row's labels slot, and at 390 px every row's date ends at the same position

#### Scenario: Slots line up when values are missing
- **WHEN** a project list at 1280 px holds one task with a label, an estimate and a date, one with only a date, and one with only a label
- **THEN** the three dates (where set) end at the row's right edge one under the other, the label chips start at the same position, and the empty slots keep their width

#### Scenario: A slot no row uses
- **WHEN** no task of a list has an estimate
- **THEN** the estimate slot takes no width on any row of that list, and the dates still end at the same position

#### Scenario: Compact density keeps the slots
- **WHEN** the user switches the density to Compact
- **THEN** the rows get shorter and every slot keeps its horizontal position

#### Scenario: Checkbox under the group bar
- **WHEN** Upcoming shows the "Tomorrow" group on a 1280 px screen with a mouse
- **THEN** the circles of its rows start 8 px from the list's edge, at the same position as the bar's chevron, and the bar's label starts where the titles of rows without a time start

#### Scenario: A subtask under its parent
- **WHEN** a project without times shows "Get three quotes" with two subtasks on a 1280 px screen with a mouse
- **THEN** the fold arrow stands before the parent's circle, the parent's circle is where every other top-level circle is, and each subtask's circle starts where the parent's title starts

#### Scenario: A fold arrow on a touch screen
- **WHEN** the same project is shown on an 820 px touch screen
- **THEN** every row's circle, with or without a fold arrow, is 24 px further in than with a mouse, the bar's chevron moves with it, and the fold arrow's 44 px area ends where the circle's begins

#### Scenario: No empty end
- **WHEN** no task of a project list has an origin and the list is not sorted by urgency
- **THEN** its rows end with the property column, the title has the room an origin would have taken, and the revealed actions still appear at the row's end on hover

#### Scenario: Room between the title and the column
- **WHEN** a row's title and its counts fill the room left of the property column
- **THEN** the title wraps or ends with an ellipsis at least 12 px before the project's marker

### Requirement: Metadata language
Row metadata SHALL be one language in every list and on every card. A list row's properties SHALL be at the metadata size in the muted text colour: in the right-hand column of a one-line row, each in its slot (the project with its marker, the labels, the estimate with its icon, the date, the assignee as an avatar named in its tooltip and for assistive technology), and in a narrower row one run of text under the title, its items separated by a middle dot, in this order: the date words with the part of the day as a suffix when the time column does not show it, the project, the labels, the estimate (`1h`, or `35m / 1h` once time was tracked, or `35m` alone without an estimate), the assignee, then the parent's name, the deadline countdown with its hourglass icon when the time column does not already hold it, the start ("Starts 3 Nov", "Started 1 Nov", "Someday"), blocked ("Blocked by 2" with its lock icon), the habit streak with its flame icon, and up to three custom field values and "+n" for the rest. The repeat mark SHALL be the repeat icon beside the title, read as "repeats" (an occurrence: "occurrence"). The marks beside the title (the priority mark, the repeat mark and the counts) SHALL be smaller than the title, with 12 px icons at the metadata size, and SHALL sit on the baseline of the title's first line, whether the title takes one line or two. A card's line SHALL keep one run in the order of the date words, the repeat word with its icon, the deadline, the start, the estimate, blocked, the streak, the field values, the assignee and the project. The origin (the icon for its kind and the external id, else the URL's host; a link opening in a new tab without passing the referrer when it has a URL, never opening the task) SHALL be in the row's trailing group and at the end of a card, except on a narrow row as "The title comes first on a narrow row" says. An imported origin (kind `import`) SHALL NOT show its id anywhere a person sees or hears it (rows, cards, the task's details and panel, its history, search results), since it is the key the importer keeps for duplicate detection: in a row or on a card without a URL it SHALL carry no origin item, and with one its item SHALL be the icon alone, a link named "Imported from <app>"; the task's details, panel and history SHALL read "Imported from <app>" (the app's name, such as Todoist or Microsoft To Do, else the provider as stored), or "Imported" without a provider. Labels SHALL be chips: each a small chip with the label's colour as a dot and its name, at most two shown, then "+n"; the full names in order SHALL be read by assistive technology, shown in a tooltip while the pointer is over the group or it has keyboard focus, and in the task panel. No other item of a row SHALL have a pill background. Counts SHALL use tabular figures, not a monospace face.

Colour SHALL carry meaning only: the priority ring on the checkbox uses the priority colour for P1, P2 and P3 and the neutral border for P4; the date text follows one due ladder by how close the task's day is to the user's logical today: a date after tomorrow in the muted tone; tomorrow, as "Tomorrow" or the time under the Tomorrow heading, in the default text tone; today, timed or not, in the accent tone; and a day before today in the danger tone. A heading that implies the day leaves the date text out, so the ladder shows on the parts that remain (a time, "evening", the repeat mark). The ladder is computed on the device from local data and changes with the logical day without a reload; the deadline keeps its neutral, warning and danger tones; the label dot is the label's colour; everything else in the row is the muted colour, and the counts the faint colour. Every colour is a token.

What the view or the group heading already says SHALL be left out, by this table; everything else is shown when set. The rule is general: a group heading that names a fact (a day, a project, a label, This Evening, Someday) SHALL leave that fact out of the rows under it.

| View or group | Left out of the row | Kept |
| --- | --- | --- |
| Inbox | the project | everything else, the origin item included |
| Today, today's group | the date word "Today" | the time in the column, "evening", the repeat word |
| Today, This Evening group | "Today" and "evening" | the time, the repeat word |
| Today, Overdue and Blocked groups | nothing | the date, so how late it is stays visible |
| Upcoming, a date group | the date words of that day | the time, "evening", the repeat word, the deadline |
| A project, list layout | the project | sections are not on rows anyway |
| A project, board | the project and the section (the column says it) | the rest, including the field values |
| A project, Later group | nothing | "Starts" and "Someday" |
| A label's view | the chip of that label | other labels, the date, counts |
| Someday | "Someday" | the project |
| A saved view grouped by project | the project | everything else |
| A project's group in Anytime, Assigned, Someday, a label's view or Completed grouped by project | the project | everything else |
| Plan and the calendar's day lists | the date words (the column says the day) | the time, the estimate, the priority ring |
| Anytime, Assigned, Completed, filters, dashboards, Next, Waiting, the review and Loop screens, Close the day, Trash | nothing | everything |

A row SHALL never omit a value because of what it is, only because the heading or the view already states it. The omission is presentation only: nothing is written, and the same task shows the same row on every device.

#### Scenario: Recurring evening task
- **WHEN** a task is due today, repeats every day and is marked for the evening, and Today shows it under This Evening
- **THEN** its row shows only the repeat icon beside the title, read as "repeats", with no date text and no pill

#### Scenario: Timed task in Today
- **WHEN** a task is due today at 10:00
- **THEN** its Today row shows "10:00" in the accent colour in the time column and no "Today" in the line, while the same task in its project shows "10:00" in the column and "Today" in the accent colour in the line

#### Scenario: Overdue stays loud
- **WHEN** a task was due three days ago with an estimate and two labels
- **THEN** its row in Today's Overdue group and in its project shows the date in the danger colour, and the estimate and the label names in the muted colour

#### Scenario: One run of text
- **WHEN** a task in Upcoming's Friday group is due at 14:00 with a 45-minute estimate, repeats weekly and has the label "work"
- **THEN** the time column shows "14:00", the repeat icon sits beside the title on its baseline, "work" is a chip with its dot in the labels slot and "45m" is muted text in the estimate slot, with no grey pill around the estimate

#### Scenario: Marks on the title's baseline
- **WHEN** a list shows a priority-1 task that repeats weekly, has 2 of 3 subtasks done and a title that wraps to two lines
- **THEN** the three bars, the repeat icon and "2/3" are smaller than the title and sit on the baseline of its first line

#### Scenario: Tracked time stays one chip
- **WHEN** a task estimated at one hour has 35 minutes tracked
- **THEN** its row reads `35m / 1h` as one item, with no second item and no glyph, and the number of visible properties is unchanged

#### Scenario: Rings distinguish the four priorities
- **WHEN** a list holds a P1, a P2, a P3 and a P4 task, and Priority circles is set to Filled
- **THEN** P1 and P2 carry their priority colours and fills, P3 has a blue outline with an empty centre, and P4 has the neutral ring

#### Scenario: Three labels on a row
- **WHEN** a task carries the labels errand, call and home, in that order
- **THEN** the row shows the chips "errand" and "call" with their dots and "+1", a screen reader hears "Labels: errand, call, home", and hovering or focusing the group shows all three names

#### Scenario: Inside the label's view
- **WHEN** the errand label's view lists that task
- **THEN** the row shows the chips of call and home only

#### Scenario: Inbox rows
- **WHEN** the Inbox is shown
- **THEN** no row carries an "Inbox" item

#### Scenario: Board card inside its project
- **WHEN** a project board shows a card with a section, a project, two labels and a deadline
- **THEN** the card shows no project and no section, and shows the deadline in the line and the two label chips

#### Scenario: Upcoming under Tomorrow
- **WHEN** Upcoming lists a task due tomorrow at 09:30 under the Tomorrow heading
- **THEN** the column shows "09:30" and the line has no "Tomorrow", and a task due tomorrow without a time has an empty column and no date text under that heading

#### Scenario: Custom field values as text
- **WHEN** a task in a project with the fields Cost, Status, Paid, Client and Vendor holds five non-empty values
- **THEN** the row's second line shows "Cost 120 · Status Ordered · Paid" in the muted colour and "+2", whose accessible name lists the rest, with no pill around any of them

#### Scenario: Issue chip opens the issue
- **WHEN** a task's origin is `{kind: "issue", provider: "github", id: "o/r#7", url: "https://github.com/o/r/issues/7"}` and the user clicks its item
- **THEN** the issue opens in a new tab, the task panel does not open, and the item's accessible name says it opens the source "o/r#7"

#### Scenario: Captured page on a card
- **WHEN** a task captured from `https://example.org/post` with title "Interesting article" is shown on the board
- **THEN** the card's line carries a link reading "example.org", and a task without an origin carries no origin item

#### Scenario: Email origin without a link
- **WHEN** a task's origin is `{kind: "email", id: "<a1@mail.example>"}`
- **THEN** its item shows the at sign and reads "Email", is not a link, and the Message-ID is not shown

#### Scenario: The Inbox names the source instead
- **WHEN** an Inbox task has the origin `{kind: "issue", provider: "github", id: "o/r#7", url: "https://github.com/o/r/issues/7"}`
- **THEN** its Inbox row is one line that ends with the issue item, as the same task's row does in a project, and no line under the title says where it came from or when

#### Scenario: A project group in Anytime
- **WHEN** Anytime lists three tasks of "Home renovation" under that project's group bar
- **THEN** none of the three rows shows the project's name or marker

#### Scenario: Tomorrow in a project
- **WHEN** a project lists a task due tomorrow without a time
- **THEN** its row reads "Tomorrow" in the default text tone, while a task due in four days reads its date in the muted tone

#### Scenario: Today without a time
- **WHEN** a project lists a task due today without a time
- **THEN** its row reads "Today" in the accent tone, and the same task under Today's own group shows no date text

#### Scenario: Midnight moves a task up the ladder
- **WHEN** a task due tomorrow is shown in a project list and the user's logical day advances
- **THEN** the row's date turns to "Today" in the accent tone without a reload, and the day after that to the date in the danger tone

#### Scenario: Deadline keeps its countdown
- **WHEN** a task due tomorrow has a deadline in two days
- **THEN** "Tomorrow" is in the default text tone and the countdown "2d" is in the warning tone

#### Scenario: Imported origin in a project
- **WHEN** a project lists a task whose origin is `{kind: "import", provider: "todoist", id: "dfc92cb10aed05a4:1"}`
- **THEN** its row carries no origin item and no text "dfc92cb10aed05a4:1", and its expanded details and the task panel read "Imported from Todoist", never the id

#### Scenario: Imported card with a link
- **WHEN** a row shows a task whose origin is `{kind: "import", provider: "trello", id: "5f3a…", url: "https://trello.com/c/AbCd1234"}`
- **THEN** its item is the download icon alone, a link to the card whose accessible name is "Imported from Trello", and "5f3a…" is neither shown nor read out

### Requirement: Group headers
Date groups, section groups, project groups, the Earlier group, the "Later" group and the Completed group SHALL use one header: a label, a count, a collapse control, and trailing actions. In a list the header SHALL be a group bar: a 38 px line on the list's own surface, with a hairline under it and no fill, with the label at the metadata size in the semibold weight and the muted tone, in sentence case whether the view generated the group (a date, Earlier, Today, This Evening, Blocked, Later, Completed, No section) or the user named it (a section, a project, a label); on a board column the header SHALL stay a plain heading on the column's surface, and so SHALL a section's own Later heading inside the section, so the section's bar stays the only bar. In a list the header SHALL follow the rows' columns: a collapsible header's chevron SHALL stand over the rows' checkboxes and its label where the titles of rows without a time start; a bar without a chevron SHALL keep the chevron's place, so every bar's label starts at the same edge. A group bar SHALL be neutral whatever the group names: a project's group SHALL show the project's configured icon beside its name, never the project's colour, and only a coloured section of a project keeps its tint. On a phone every group of a list SHALL be the same quiet heading, starting at the same edge. The day lists of the calendar's phone agendas (the Week's days, the Plan's days with their load bar) SHALL keep their own day heading, which names the day in the body size and marks today in the accent, because a day there is a page section rather than a group of a list. The count SHALL follow the label as a plain figure in the faint tone and tabular figures, with no pill, the same in every list, on a board column and on a phone. Every group of a list SHALL leave the same 12 px under its last row. A collapsed group SHALL show only its label, its count and its actions, except a collapsed day of Upcoming, which SHALL also show the titles of its first tasks in the faint tone, cut with an ellipsis (see builtin-view-options "Calm Upcoming"); a collapsed date group in any other list keeps the count only. Trailing actions SHALL appear on hover, focus or touch, except the actions of the Earlier group, which SHALL be visible at all times. No group header SHALL use the danger tone. Collapse state SHALL be remembered per device; the Earlier group of Today SHALL be collapsed by default on a device that never opened or closed it while it holds more than five tasks, and open by default otherwise. This is presentation only and behaves the same offline.

#### Scenario: Collapse a date group
- **WHEN** the user collapses "Tomorrow" in Upcoming and reloads
- **THEN** "Tomorrow" stays collapsed on this device and shows its count and the faint titles of its first tasks

#### Scenario: A collapsed date group in a project
- **WHEN** a project grouped by date has its "Tomorrow" group collapsed
- **THEN** the bar shows "Tomorrow" and its count, and no titles

#### Scenario: A generated and a named group
- **WHEN** Upcoming shows the "Tomorrow" group and a project shows its "Planning" section
- **THEN** "Tomorrow" and "Planning" are both group bars in sentence case at the metadata size, semibold, in the muted tone, with a hairline under them and no fill, each with its count as a plain figure after the label

#### Scenario: A project group and the Inbox group
- **WHEN** Anytime lists Inbox tasks and tasks of the orange project "Home renovation" at 1280 px and at 390 px
- **THEN** both groups are the same neutral bar at 1280 px and the same quiet heading at 390 px, their labels start at the same edge, and only the project's icon, when it has one, tells them apart

#### Scenario: Earlier is quiet
- **WHEN** Today lists three tasks due before today
- **THEN** the first group bar reads "Earlier" in the default text tone with "3" in its pill, each task's date is in the danger tone, and no other part of the group is red

#### Scenario: Earlier collapsed by default
- **WHEN** a user who never touched the group opens Today with eight tasks due before today
- **THEN** the Earlier group shows its label, "8", "Move all to today" and "Reschedule…" and no rows, and opening it is remembered on this device

#### Scenario: Earlier open by default
- **WHEN** a user who never touched the group opens Today with two tasks due before today
- **THEN** the Earlier group shows its two rows

#### Scenario: A section's Later heading
- **WHEN** the section "Garden" holds two active tasks and one deferred task
- **THEN** after the two rows the section shows a plain "Later" heading with "1" in its pill and a collapse control, without the raised fill

#### Scenario: A count apart from a date
- **WHEN** Upcoming shows "Wednesday, Dec 9" with three tasks
- **THEN** "3" stands in a pill after the date, with a gap and its own surface, and a screen reader hears "3 open tasks"

### Requirement: Empty groups
A group with no open tasks SHALL be hidden when it is generated (a date, "No section", "Later"; "No section" counts the tasks in its Later), and SHALL show only its header when it is user-created (a section). A section whose tasks are all completed SHALL show "n completed" in its header with a control that reveals them, except while the project shows its Completed group, which holds those tasks.

#### Scenario: Done section
- **WHEN** a project's "Done" section holds two completed tasks and no open one
- **THEN** its header reads "Done · 2 completed" with a Show control, and no empty body is rendered

#### Scenario: Done section with the Completed group on
- **WHEN** the same project has "Show completed tasks" on
- **THEN** the "Done" header shows no "n completed" and no Show control, and the two tasks are in the Completed group at the end of the list

### Requirement: Nothing between the header and the list
Above the first task of a list there SHALL be at most the page header and the quick add, and the quick add SHALL end at its field and its preview chips: no help link, hint line or note under it. Filters (duration, labels, assignee), layout switches, disclosures, sort notes, promotions, help links and first-run guidance SHALL live in the page header, its menus, the overflow, the Help panel or an overlay, never as rows above or inside the list. The one exception SHALL be Today's agenda of calendar events (OpenSpec `today-agenda`), which is content the user turned on and SHALL show between the quick add and the first task only while it is on and today has events. A list with no task SHALL show its empty view (see "Empty views") in the place of the rows, with nothing between the quick add and it apart from that agenda. This is presentation only and behaves the same offline.

#### Scenario: First task on a phone
- **WHEN** the Inbox with eight tasks opens on a 390×844 screen with the keyboard closed
- **THEN** at least four tasks are visible without scrolling

#### Scenario: Filter affordance
- **WHEN** the user activates Filter in the page header of Today and chooses "Quick wins"
- **THEN** the list is filtered and one active chip with a clear control appears in the header, not above the list

#### Scenario: No help row under the quick add
- **WHEN** a new browser opens the Inbox and has never added a task
- **THEN** the page shows the header, the quick add and the first task, and the only Help control on the page is the header's Help action

#### Scenario: First visit on a fresh account
- **WHEN** an account opens the Inbox for the first time
- **THEN** the list page holds the header, the quick add and the empty view only; the start guide is an overlay over it

#### Scenario: Today's agenda
- **WHEN** the user turned on Today's calendar events and today holds two events
- **THEN** Today shows the header, the quick add, the agenda and then the first task; with the option off it shows the header, the quick add and the first task

### Requirement: Density preference
Settings → Appearance SHALL offer a density of Comfortable (default) or Compact, synced with the appearance preferences, applied to rows, group headers and the sidebar at once.

#### Scenario: Compact rows
- **WHEN** the user chooses Compact
- **THEN** single-line rows are 36 px tall instead of 44 px on fine-pointer devices, and touch targets stay 44 px on coarse pointers

### Requirement: Completion feedback
Completing a task SHALL write the completion as an ordinary operation at once (applied locally first, queued for sync, converging by last-writer-wins) and SHALL update every count live at that moment. The row SHALL then play a completion sequence within the moment duration: the check mark fills and pops, the title gains a strike-through and the row's text fades, the row collapses while the rows below move up, and the Undo toast enters; the list SHALL keep the row on screen as a *departing* row during the sequence, where it takes no input except Undo and is not counted or selectable. Completing several tasks in quick succession SHALL play each sequence independently without queueing and without delaying any write. Undo during the sequence SHALL cancel the departure and keep the row in place. Under reduced motion only the row's opacity fades; under no motion the row leaves at once. A board card SHALL play the same sequence in its column. Undo SHALL reopen the task as an ordinary operation, applied locally first, so it works offline and converges by last-writer-wins. The toast SHALL offer Undo for five seconds after a single completion.

#### Scenario: Undo a completion offline
- **WHEN** the device is offline, the user completes a task and activates Undo in the toast
- **THEN** the task is open again at once, the reopening is queued right after the completion as an ordinary op, and other devices converge on the open state

#### Scenario: The write does not wait for the animation
- **WHEN** the user completes a task and the device loses power 50 ms later
- **THEN** the completion is already in the local database and syncs on the next start

#### Scenario: Three in a row
- **WHEN** the user presses the complete key on three consecutive rows within half a second
- **THEN** each row starts its own sequence as its key is pressed, the cursor moves on at once each time, and all three completions are written in the order pressed

#### Scenario: Undo mid-sequence
- **WHEN** the user completes a task and activates Undo 200 ms later
- **THEN** the row stops departing, returns to its open state in place, and no second move plays

#### Scenario: Departing row is not a target
- **WHEN** a row is departing and the user presses the select key or drags over it
- **THEN** the selection and the drop position skip it as if it had already left

#### Scenario: A repeating task rolls forward
- **WHEN** the user completes a task that repeats every Monday
- **THEN** the check mark pops and returns to its open state, the date crossfades to the next Monday, the row tints briefly instead of leaving, and the toast names the next occurrence with Undo

#### Scenario: A habit keeps its streak
- **WHEN** the user completes a habit due today
- **THEN** the repeating sequence plays and the streak chip updates its number with a fade

#### Scenario: Card on a board
- **WHEN** the user completes a card on the board
- **THEN** the card plays the completion sequence, collapses, and the cards below it in the column move up

### Requirement: Single-action undo
Deleting a task from any surface, moving it to another project, changing its date or parking it SHALL offer the same Undo toast as bulk actions, replacing the previous offer. Every delete path SHALL write through the same undoable trash, whether it comes from the row menu, the command palette, Vim's `dd`, the Filter view or a saved view, so all of them restore the task and its subtasks the same way.

#### Scenario: Delete then undo
- **WHEN** the user deletes a task from its row menu and activates Undo
- **THEN** the task returns to its place with its subtasks and no tombstone remains after sync

#### Scenario: Delete from the command palette
- **WHEN** the user runs "Move Write the report to the Trash" in the command palette
- **THEN** the task goes to the Trash and the toast offers Undo, exactly as its row menu does

#### Scenario: Delete with Vim
- **WHEN** the user selects one task and presses `dd` with Vim keybindings on
- **THEN** the task goes to the Trash and the toast offers Undo

#### Scenario: Delete from a Filter or saved view
- **WHEN** the user presses Delete on a row of the Filter view or a saved view
- **THEN** the task goes to the Trash and the toast offers Undo

### Requirement: Bulk selection does not shift rows
The selection checkbox SHALL take the place of the task checkbox only while a selection is in progress (a row is ticked, or touch Select mode is on), so the row does not change width or alignment. Hover and keyboard focus SHALL NOT replace the task checkbox: clicking it always completes or reopens the task.

#### Scenario: Hover a row
- **WHEN** nothing is ticked and the pointer enters a row in a project list
- **THEN** the task checkbox stays in place and the title does not move

#### Scenario: Selection in progress
- **WHEN** one row is ticked
- **THEN** every row shows the selection checkbox where the task checkbox was and no title moves

### Requirement: Drag feedback
A dragged row SHALL lift with the popover elevation and a slight scale, the drop position SHALL show as a line with a dot at its start, and dropping on the middle of a row SHALL ring that row. Under reduced motion the lift is an opacity change. In a task list that shows subtasks under their parents the line SHALL start at the indent of the level the dragged task lands on. In the sidebar's project tree the line SHALL start at the indent of the level the dragged project lands on, and a dragged project SHALL show only this indicator: the ring a project row shows while a task is dragged onto it SHALL not appear.

#### Scenario: Start a drag
- **WHEN** the user drags a task in a project list
- **THEN** the row lifts and the target line appears between rows as the pointer moves

#### Scenario: Line at the level
- **WHEN** the user drags a top-level task below a subtask two levels deep and moves the pointer one indent to the right
- **THEN** the line starts one indent in, at the level of the subtask's parent

#### Scenario: Drag a project in the sidebar
- **WHEN** the user drags the sub-project "Acme" over the top edge of the top-level project "Clients"
- **THEN** one line with a dot appears above Clients at the top level's indent, no row is ringed, and dropping makes Acme a top-level project before Clients

### Requirement: Skeleton loading
While a list, the panel or a settings page waits for local data, it SHALL show skeleton rows in the row's shape, never a spinner or a "Loading…" sentence; the skeleton SHALL be replaced in place. On a device whose local store held no tasks and had never synced when the app started, the tasks SHALL count as not yet read until that device's first copy of the account ends (the last page of its first sync), while sync runs; offline or when sync stops with an error, the screen SHALL show what the device has. A screen SHALL draw what depends on its local data only once that data has been read, never an empty state, empty groups, a header that is replaced, or a sidebar group that opens and then folds first: a list, a project and Statistics draw nothing below the shell until then, and the Plan, Projects and Updates show their skeleton. The calendar's Day, Week and Month SHALL keep their grid's frame (the weekday header, the cells, the hour lines) while the tasks are read and leave out what would read as an empty day: a day's load ("0m / 8h"), the Unscheduled lane's word, slots ("0 of 0 done") and "Nothing planned.", keeping their room so nothing moves when the tasks arrive. A settings section whose cards ask the server SHALL draw its cards together once each has its first answer, waiting at most 600 ms, so a card that grows with its answer does not push the cards below it. On these screens the audit's layout shift (M12) SHALL stay at or below 0.1 at every width.

#### Scenario: Cold start
- **WHEN** the app opens before the local database has answered
- **THEN** the content column shows skeleton rows that are replaced by tasks without a layout jump

#### Scenario: Project opens with its tasks
- **WHEN** a project with three sections opens on a phone before the local database has answered
- **THEN** the sections appear with their tasks in one step, without first showing empty sections or "This project has no open tasks"

#### Scenario: Subtitle arrives on a phone
- **WHEN** the Inbox opens at 360 px with planned tasks without a project
- **THEN** the Inbox's own tasks appear in one step, and nothing appears under the title or after the list later

#### Scenario: Settings cards answer at different times
- **WHEN** Settings → Integrations opens and the app passwords answer 200 ms after the calendar feeds
- **THEN** the section's cards appear together when the last first answer arrives, and after 600 ms they appear in any case

#### Scenario: Later reloads do not hide the page
- **WHEN** the user creates an app password and the list reloads
- **THEN** the section stays visible while it reloads

#### Scenario: The calendar opens with its tasks
- **WHEN** the Day, the Week or the Month opens before the local database has answered
- **THEN** the grid's frame is drawn at once without load figures, slots, the lane's word or "Nothing planned.", and the tasks and figures then appear in place without moving the grid

#### Scenario: First copy on a new device
- **WHEN** a person signs in on a device that held nothing and the Plan opens before the first sync has brought the tasks
- **THEN** the Plan shows its skeleton until the first copy ends, then the days with their tasks in one step, never "Nothing planned" first

### Requirement: Large lists stay responsive

Task lists SHALL do work in proportion to what changed, not to the size of the list or of the task store. Moving the cursor SHALL re-render only the row it leaves and the row it reaches. One write (local or from sync) SHALL read the stored tasks once for every list, count and badge on screen together, not once per component. Grouping a list SHALL take time linear in the number of tasks. With end-to-end encryption on, rows SHALL NOT each open their own query. This holds offline as online: the lists read local storage either way, and every device converges as before because only reads change.

#### Scenario: Cursor moves in a long list

- **WHEN** a project lists 2,000 tasks and the user presses `j` or `k`
- **THEN** at most the two rows whose selection changed render again

#### Scenario: One write with the sidebar and a project open

- **WHEN** a project of 2,000 tasks is open with the sidebar and one task is renamed
- **THEN** the stored tasks are read about once to update the list, the sidebar counts and the project header

#### Scenario: Synced changes refresh every view

- **WHEN** a sync batch lands while the device was offline or online
- **THEN** every open list, count and badge shows the new state from one shared read

#### Scenario: Grouping a large list

- **WHEN** 20,000 tasks fall into one group of a list
- **THEN** grouping them takes linear time (milliseconds, not seconds)

### Requirement: Lists for assistive technology

The keyboard cursor of a task list SHALL be real focus: when the cursor moves to a row, that row's open control SHALL take focus, unless focus is outside the list (the task panel, a dialog, the quick add, a text field, the sidebar), which keeps focus. The cursor row SHALL be marked as current. Rows of the project and Inbox trees SHALL expose their level and their position among their visible siblings. Each row's complete control SHALL be named after its task ("Complete Buy milk", "Reopen Buy milk"), and a title that cannot be decrypted SHALL NOT be read out as ciphertext. Cursor moves SHALL still re-render only the row left and the row reached. This is presentation only and behaves the same offline.

#### Scenario: Moving the cursor

- **WHEN** a list is shown and the user presses `j`
- **THEN** focus is on the first row's open control and the row is marked as current

#### Scenario: Focus stays in the panel

- **WHEN** focus is in the task panel and the cursor moves
- **THEN** focus stays in the panel

#### Scenario: Subtasks

- **WHEN** a project shows a task with two subtasks
- **THEN** the subtask rows are level 2 and positions 1 and 2 of 2

#### Scenario: Complete button

- **WHEN** a row shows the task "Pack"
- **THEN** its complete button is named "Complete Pack"

### Requirement: Completed group in a project
Outside a reusable list (OpenSpec `reusable-lists`), a project's Display options SHALL offer **Completed tasks** (Hide or Show) in the list layout and in the board layout, one personal synced choice per project shared by both layouts. Until it is chosen, the list SHALL show them and the board SHALL hide them; the Project menu SHALL NOT offer it. While shown, the project's list SHALL end with a "Completed" group holding every completed (not skipped) task of the project that its filters let through, in the list's Order by (`list-display-options` "Grouping and order of a project or label list"), the same order as the open tasks; under manual order, the default, most recently completed first, and the project's board SHALL end with a Completed column (`sections-and-boards` "Completed column on a project board"). The group SHALL be closed by default with its count on the heading, and its open or closed state SHALL be remembered on the device. Completing a task SHALL move it into the group; unticking a task in the group SHALL reopen it and return it among the open tasks. While hidden and the project has completed tasks, a list with open tasks SHALL end with one line, "n completed tasks hidden by display options" and a Show link that chooses Show. The timeline SHALL be unchanged. In a reusable list the group SHALL always be shown, headed "Completed" like any other, whatever is stored, the panel SHALL NOT offer the choice, and the hidden-tasks line SHALL NOT appear. A completed task's circle SHALL show the filled check without the priority ring. The choice SHALL work offline, reach the user's other devices after sync, and converge by the last writer.

#### Scenario: Groceries reused
- **WHEN** a user opens a Groceries project where Milk and Eggs were ticked off, Eggs last, and unfolds the Completed group
- **THEN** the group's heading reads "Completed 2", Eggs is listed above Milk, both show a ticked circle, and unticking Milk puts it back among the open tasks

#### Scenario: Off by default
- **WHEN** a user opens the board of a project they never chose anything for
- **THEN** it has no Completed column, while its list ends with the folded Completed group

#### Scenario: Hidden
- **WHEN** a user chooses Completed tasks: Hide in a project where two tasks were completed
- **THEN** no Completed group is shown, the list ends with "2 completed tasks hidden by display options · Show", and Show brings the group back on every device

#### Scenario: Board layout
- **WHEN** a project where nothing was chosen is shown as a board and the user opens Display options
- **THEN** Completed tasks reads Hide, and choosing Show ends the board with a folded Completed column

#### Scenario: One preference for both layouts
- **WHEN** the user chooses Completed tasks: Show on the board of "Renovation" and switches to the list layout
- **THEN** the list ends with the Completed group, and after sync the user's phone shows it in both layouts too

#### Scenario: Reusable list ignores the device preference
- **WHEN** a project whose completed tasks were hidden, by the synced choice or by the device's old one, is made a reusable list and Milk was ticked off
- **THEN** the list ends with "Completed 1" holding Milk, and Display options offers no Completed tasks

#### Scenario: A list ordered by name
- **WHEN** the Groceries project is ordered by Name, Z to A, and Milk and then Eggs were ticked off
- **THEN** its Completed group lists Milk above Eggs, and in manual order Eggs above Milk

### Requirement: Inline title editing
In the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places, a qualifying fine-pointer click on the title of the row that was already selected when the press began SHALL turn its title into a text field in place, with the caret where the user clicked ("A click selects the row, a second click edits its title"). This SHALL hold with the task page preference, beside the side panel and in the Inbox's split alike. `F2` on a selected editable row SHALL open the same editor with the caret at the end. Enter or a click outside the row SHALL save the title and end editing without opening an add field. Esc SHALL discard the title change and leave the row selected. `Shift+Enter` SHALL save and open the task with the caret at the end of its notes, as `Shift+Enter` in quick add starts a new task's notes (#4096). Only one row SHALL be edited inline at a time. Pressing and moving in its field selects text, and the other rows stay draggable. Edits SHALL apply locally at once, work offline and converge per field like any title edit, also while the side panel shows the same task. Viewers SHALL never get the inline editor. Under the account's "Open details" choice ("Click a task to: the account's choice and the server's default") a click SHALL never start the editor; `F2` and **Edit** still do. The row's controls keep their own actions.

The existing single-row actions menu SHALL offer **Edit** in those lists for one writable task or subtask. On touch, the menu is reachable with the existing hold gesture and through More actions where available. The action SHALL select the row and focus the title field in the same row without opening the task. The compact touch editor SHALL provide visible and accessible **Save** and **Cancel** controls. It uses the existing title operation, leaves the checkbox and nesting controls in place and restores focus to the list after saving or cancelling. The bulk menu and viewers SHALL have no Edit action.

In the phone preview below 768 px, a short left swipe released at 48 px or more and below 96 px on a writable row SHALL open and focus its compact title editor during the release gesture. The pencil is feedback during the swipe. A release at 96 px or more SHALL open Schedule. The title swipe SHALL be unavailable during bulk selection or while the row is editing, and SHALL not open the task page.

#### Scenario: Fix a typo in place
- **WHEN** "Renew pasport" is the selected row and the user clicks inside its title between "pas" and "port", types `s` and presses Enter
- **THEN** the title is "Renew passport", no panel or page opened, and the row stays selected

#### Scenario: Cancel
- **WHEN** the user is editing a title inline and presses Esc
- **THEN** the title is unchanged, the editor closes and the row is still selected

#### Scenario: Keyboard start
- **WHEN** a row is selected with `j` and the user presses `F2`
- **THEN** the row's title becomes editable with the caret at the end

#### Scenario: Open the details from the editor
- **WHEN** the user is editing inline and presses `Shift+Enter`
- **THEN** the title is saved, the task opens, and the caret is at the end of its notes, also when the panel was already showing that task

#### Scenario: Edit beside the side panel
- **WHEN** the side panel shows "Order the tiles", its row is selected, and the user clicks its title in the list, types " and grout" and presses Enter
- **THEN** the row's title is edited in place, the panel's title reads "Order the tiles and grout", and the panel stays open on it

#### Scenario: Panel open means switch
- **WHEN** the panel shows one task and the user clicks another task's title
- **THEN** the panel shows the clicked task and no inline editor opens

#### Scenario: Phone
- **WHEN** the user taps a task's title on a 390 px wide touch screen
- **THEN** the task opens as its page as before, and no title field opens

#### Scenario: Edit a subtask from the row menu on a phone
- **WHEN** the user holds an editable subtask in a manually ordered project on a 390 px touch screen, chooses **Edit**, changes the title and taps Save
- **THEN** the field starts focused in the subtask's existing row, the task remains in the same tree position, and the title is saved without opening the task

#### Scenario: Short and full left swipes on a phone
- **WHEN** the user swipes a writable row 60 px left
- **THEN** the row opens and focuses the compact title editor on release
- **WHEN** the user swipes a row 100 px left
- **THEN** the existing Schedule sheet opens

#### Scenario: Cancel a title edit on touch
- **WHEN** the user changes the inline draft and taps Cancel
- **THEN** the original title remains and the row receives focus

#### Scenario: Viewer on touch
- **WHEN** a viewer holds a subtask in a shared project
- **THEN** the action menu has no **Edit** and a tap can still open the subtask

#### Scenario: Title editing is a separate choice on a hybrid
- **WHEN** a user taps a title with a finger on a 1024 px tablet with a mouse connected
- **THEN** the tap opens the task as before and the same row's **Edit** menu action remains available only for editable tasks

#### Scenario: Saving an existing title leaves creation idle
- **WHEN** a user edits a nested subtask inline, changes the title and presses Enter
- **THEN** the title saves, the row stays at the same level, focus returns to the list, and neither a new task nor an add field appears

#### Scenario: Viewer
- **WHEN** a viewer of a shared project clicks the title of the selected row
- **THEN** no title field opens and the row stays selected

#### Scenario: Preference to open details
- **WHEN** a device had stored the old device preference "Click a task to: Open details", the account's choice is "Select, then edit the title", and the user clicks the title of a row that is not selected with the task page preference
- **THEN** the row is selected and no page opens, as on the account's other devices

#### Scenario: Selecting text does not drag
- **WHEN** the user is editing a title inline in a manually ordered list and drags across the words in its field
- **THEN** the words are selected, the row does not move, and every other row can still be dragged

#### Scenario: Empty area opens the panel
- **WHEN** a user with the side panel clicks a row in the space between its title and its project name
- **THEN** the row is selected and the task shows in the panel, and no inline editor opens

#### Scenario: Empty area with "Open details"
- **WHEN** a device had stored the old device preference "Click a task to: Open details", the account's choice is "Select, then edit the title", and the user clicks a row's left padding with the task page preference
- **THEN** the row is selected and no page opens

#### Scenario: Controls keep their actions
- **WHEN** the user clicks a row's checkbox, its chevron or its revealed More action
- **THEN** the task completes, its subtasks fold, or the row menu opens, and no title field opens

#### Scenario: A drag does not open
- **WHEN** the user presses a row's empty area, drags it to another place in a manually ordered list and releases
- **THEN** the task moves and the panel does not open

### Requirement: Contextual edit bar
While a row is edited inline, a bar SHALL show under its title with Date, Priority, Labels and Project, each showing the task's value or a muted placeholder, and an Open details control. Each control SHALL open the same editor the task panel uses for that property and write the same change. Tab SHALL move from the title into the bar, and the bar's popovers SHALL not count as clicks outside the row.

#### Scenario: Make it tomorrow without the panel
- **WHEN** the user is editing "Call the bank" inline, chooses Date and then Tomorrow
- **THEN** the task is due tomorrow, the bar's Date reads "Tomorrow", the inline editor is still open, and no panel opened

#### Scenario: Labels from the bar
- **WHEN** the user opens Labels from the bar and ticks "errand"
- **THEN** the task gains the label "errand" and the editor stays open until the user saves or clicks away

#### Scenario: Details
- **WHEN** the user activates Open details in the bar
- **THEN** the title is saved and the panel opens on the task

### Requirement: Clearing the selection
A click on any empty part of the content column (between or below the rows, the page margins, the empty part of the page header) SHALL save an open inline edit, clear the selection and close the task panel. Clicks inside the panel, inside a popover, menu or dialog, or on a control SHALL NOT clear it. Esc SHALL keep closing the panel first and then clearing the selection.

#### Scenario: Click below the list
- **WHEN** a task is selected with the panel open and the user clicks the empty space below the last row
- **THEN** no row is selected, the panel is closed, and the list has its full width

#### Scenario: Click inside the panel
- **WHEN** a task is selected with the panel open and the user clicks the panel's notes
- **THEN** the task stays selected and the panel stays open

#### Scenario: Inline edit is saved
- **WHEN** the user has typed a new title inline and clicks the page margin
- **THEN** the new title is saved and no row is selected

### Requirement: Selected row indicator
The selected row SHALL be marked by a 2 px accent bar at its leading edge on the neutral selected-row surface, with no border or ring around the row. Hovering a row SHALL give it the neutral hover surface, lighter than the selected row's, and, on a fine pointer from 768 px, reveal the row actions (see "Revealed row actions") in the place of the trailing group; nothing else: no border, ring, shadow or size change, and the row's metadata line SHALL keep its colours while hovered. Hovering the selected row SHALL add nothing to its selection marks beyond the revealed actions. The indicator SHALL meet 3:1 non-text contrast against the list background in the light and dark themes, SHALL differ from hover and from ticked rows, and SHALL not change the row's size or the position of its content. Keyboard focus SHALL keep its focus outline, drawn as an inset ring on the row's own rounded edge rather than around the title or any part of the row, with 3:1 contrast against the selected and the plain row surface; focus from a pointer SHALL draw no ring.

#### Scenario: Selected and hovered rows differ
- **WHEN** one row is selected and the pointer hovers another
- **THEN** the selected row shows the leading accent bar on the selected-row surface, the hovered row only the lighter hover surface plus its revealed actions, and neither has a ring

#### Scenario: Contrast in dark mode
- **WHEN** the theme is dark and a row is selected
- **THEN** the leading bar has at least 3:1 contrast against the list background

#### Scenario: Hover over a two-line row
- **WHEN** the pointer moves over a row with a title and a metadata line on a 1280 px screen
- **THEN** the hover surface appears behind it and the actions appear at its right edge, nothing in the row moves or changes size, and the metadata keeps its colours

#### Scenario: Hover over the selected row
- **WHEN** the pointer moves over the selected row
- **THEN** the row keeps its bar and surface and shows only the revealed actions in addition

#### Scenario: Keyboard focus on the selected row
- **WHEN** the user moves the cursor with `j` to a row in the light and the dark theme
- **THEN** the row shows its bar and surface and one focus ring along its own edge, no box is drawn around its title, and the ring has at least 3:1 contrast against the row

#### Scenario: A click
- **WHEN** the user clicks a row's title with a mouse
- **THEN** the row is selected with its bar and surface and no focus ring

### Requirement: Empty views
A view with nothing to list SHALL show one empty view, centred in the content column: one sentence, at most one primary action, and at most one secondary text link; no icon, no second sentence, no second button, no printed key hint. The action's key, when it has one, SHALL be in its tooltip on fine-pointer devices only. A list that shows its own quick-add field above the empty view SHALL offer no "Add a task" button: the field is the way to add, and `q` still focuses it (or opens the quick-add sheet on a touch device). Each view's copy is a scenario below. The empty view SHALL be one region with the sentence as its heading, reads local data (so it is the same offline) and writes nothing.

#### Scenario: Inbox
- **WHEN** the Inbox has no open task
- **THEN** it reads "Inbox zero: every task has a place." with no button and no link, under the Inbox's quick add

#### Scenario: Empty Today on a phone
- **WHEN** Today has no tasks on a touch device
- **THEN** it reads "Nothing due today." with an "Open Upcoming" link, no button and no key hint, and the quick add above it stays the way to add

#### Scenario: Empty Today on a desktop
- **WHEN** Today has no tasks on a desktop with a mouse
- **THEN** the same sentence and link are shown, no button and no hint, and `q` focuses the quick add

#### Scenario: Everything waits
- **WHEN** Today has three tasks that are all blocked by other tasks
- **THEN** it reads "Nothing is ready to start today." with the link "3 waiting for other tasks", which opens Waiting, and no button

#### Scenario: Upcoming, Anytime, Someday
- **WHEN** Upcoming, Anytime or Someday has no task
- **THEN** it reads "Nothing scheduled yet.", "Nothing waiting for a free moment." or "Nothing parked for later." with no button and no link

#### Scenario: Assigned to me
- **WHEN** nothing is assigned to the user
- **THEN** it reads "Nothing is assigned to you." with "Open Inbox"

#### Scenario: Next and Waiting
- **WHEN** no project has a next action, or nothing is waiting
- **THEN** Next reads "Add a next step to a project." with "Walk your projects", and Waiting reads "Nothing is waiting on anyone." with "Open Next"

#### Scenario: Project
- **WHEN** a project in the list layout has no open task
- **THEN** it reads "This project has no open tasks." with no button, or with "Open Inbox" when the project is read-only for the user (it has no quick add)

#### Scenario: Project with completed tasks only
- **WHEN** a project's tasks are all completed and its Completed group is off
- **THEN** the empty view offers the link "Show 4 completed", which turns the Completed group on

#### Scenario: Label
- **WHEN** no open task carries the label
- **THEN** it reads "No open task carries this label." with no button; the label's quick add above applies the label

#### Scenario: Filters
- **WHEN** a filter query, a saved filter or the duration filter matches no task
- **THEN** it reads "No task matches this filter." with "Clear the filter", "No task matches this view." with "Edit the view", or "No task matches this duration filter." with "Clear the filter"

#### Scenario: Completed has no quick add
- **WHEN** Completed is empty
- **THEN** it reads "Nothing completed yet." with "Open Today" and no "Add a task"

#### Scenario: Trash
- **WHEN** the Trash is empty
- **THEN** it reads "The Trash is empty." with one "Open Inbox" button and nothing else

#### Scenario: Calendar day
- **WHEN** the Day view or the month's day list has nothing planned for its day
- **THEN** it reads "Nothing planned." with "Add a task", which opens quick add with that day as the date

#### Scenario: Empty days of the week agenda and Plan
- **WHEN** a day of the week agenda or of Plan has nothing planned
- **THEN** that day shows one quiet line, "Nothing planned." in the faint tone with a ghost "Add a task" that opens quick add with that day as the date, and not an empty view, so an empty week does not repeat seven empty views

#### Scenario: Inbox triage
- **WHEN** triage runs out of Inbox tasks
- **THEN** it reads "Inbox zero: every task has a place." with "Back to the Inbox"

#### Scenario: Gone target is not an empty view
- **WHEN** a project or label route names one that no longer exists
- **THEN** the page keeps its own note with the way back, not an empty view

#### Scenario: A task arrives
- **WHEN** the Inbox shows its empty view and another device captures a task, which syncs
- **THEN** the empty view is replaced by the task's row without a reload

#### Scenario: Place
- **WHEN** no open task happens at a saved location
- **THEN** its page reads "No open task happens at this location." with no button

### Requirement: Time column
Below 40 rem of row width every task list SHALL reserve, between the checkbox and the title, a column for the one value that places a task in the day: the due time in the user's time format; or, when the task has no due time and has a part of the day that its group heading does not state, the part's icon (Morning, Afternoon or Evening, its name in the tooltip and the accessible text); or, when the task has neither and has a deadline, the deadline countdown (`3d`, `Today`, `2d over`) in its tone; or nothing. The column SHALL be shown for a whole list, at one width per list computed from the widest value the user's time format can produce, in tabular figures at the metadata size, when at least one visible row has a value for it, and SHALL be absent otherwise, so the checkbox position never changes and titles align within a list. The time SHALL take the date's tone rules: accent when the task is due today, danger when overdue, muted otherwise. A zone-fixed due SHALL show the viewer's local time in the column and its zone hint in the metadata line. From 40 rem of row width the time column SHALL take no room: the same value SHALL stand in the When slot at the row's end, after the date it belongs to ("10:00" today, "Fri 09:00"), in the same tones, so every title starts right after its checkbox. The column is presentation only: it reads the row's own fields, writes nothing, and is the same offline and on every device. Below 768 px the column SHALL take no room on a row without a value; a row with one SHALL show it before the title at its own width, so a day on a phone still scans by its times while an untimed row keeps the width for its title.

#### Scenario: A day scans as a schedule
- **WHEN** Today, 36 rem wide beside a docked panel, lists tasks due at 09:00, 11:30 and 14:00 and one without a time, in the 24-hour format
- **THEN** the three times are stacked in one column of equal width in tabular figures, the fourth row's column is empty, and all four titles start at the same position

#### Scenario: Width follows the time format
- **WHEN** the user switches the time format from 24-hour to 12-hour while a list narrower than 40 rem shows times
- **THEN** every list's column widens at once to fit "12:00 PM" and the titles move together, without a reload

#### Scenario: Deadline in the column
- **WHEN** today is 2026-10-14 and a task with no due time has the deadline 2026-10-17, in a list narrower than 40 rem
- **THEN** its column shows "3d" in the warning tone, and the metadata line does not repeat the countdown

#### Scenario: Time and deadline
- **WHEN** a task is due today at 10:00 and has the deadline 2026-10-17, in a list narrower than 40 rem
- **THEN** the column shows "10:00" in the accent and the line shows the countdown "3d" with its hourglass

#### Scenario: No column for an untimed list
- **WHEN** a project lists six tasks, none with a due time or a deadline
- **THEN** no column is rendered and the titles start directly after the checkbox

#### Scenario: Overdue time
- **WHEN** a task was due yesterday at 18:00 and is listed in Today's Overdue group, in a list narrower than 40 rem
- **THEN** the column shows "18:00" in the danger tone and the line shows yesterday's date in the danger tone

#### Scenario: Zone-fixed due
- **WHEN** a task is due at 15:00 fixed to Europe/Rome and the viewer is in America/New_York, in a list narrower than 40 rem
- **THEN** the column shows "09:00" and the line shows "fixed to Europe/Rome" in the faint colour

#### Scenario: The time at the row's end on a computer
- **WHEN** Today lists "Standup" at 09:30 and "Water the plants" without a time in a list 60 rem wide
- **THEN** both titles start right after their checkboxes, and "09:30" stands in the When slot at the end of Standup's row

#### Scenario: Times lead their rows on a phone
- **WHEN** Today lists "Standup" at 09:30 and "Water the plants" without a time on a 390 px phone
- **THEN** "09:30" stands before "Standup", and "Water the plants" starts right after its checkbox with no empty column before it

#### Scenario: Evening in the column
- **WHEN** Upcoming's Friday group, narrower than 40 rem, lists an evening task without a due time and a task due at 09:00
- **THEN** the first row's column shows the evening icon, named "Evening", the second shows "09:00", both titles start at the same position, and the first row's date line carries no "evening" word

### Requirement: Revealed row actions
On a fine pointer from 768 px wide, a row SHALL hold four actions at its right edge, shown while the pointer is over the row or keyboard focus is on one of the actions themselves, as one small floating cluster on the popover surface over the row's end, at every row width: over the end of the property column of a one-line row, and over the end of the title's first line of a narrower row, which keeps no room for them. Focus on the row's open control alone SHALL NOT show them, so moving the cursor with `j`, `k` or a click never covers the row's title. The actions are: Edit, which opens the inline editor on that row as `F2` does ("Inline title editing", "Edit and Open details from a row"), on a row the user may change in a list that offers inline editing, and in its place on any other row Show details, which shows the task's details under the row as → does (Hide details while they are shown, see "Expanded rows"); Schedule, which opens the task panel's When popover anchored to the row, on its Do on tab, whose other tabs (Start, Deadline, Repeat, Reminders, and Sector while time sectors apply) set the rest of the task's dates and its repeat rule without opening the task; Priority, which opens the same priority choice as `1` to `4`; and More, which opens the row menu as `.` does. The actions SHALL be real buttons at all times, reachable by Tab from the row's open control and back with Shift+Tab, named with their key in their tooltips, with targets of at least 24 by 24 CSS pixels and 8 px apart (WCAG 2.2 2.5.8), and SHALL never be obscured by the sticky page header, the selection bar or a toast when focused (WCAG 2.2 2.4.11). `j` and `k` SHALL keep moving focus from open control to open control, skipping the actions. Revealing the actions SHALL NOT change the row's height, move the title or the properties, or hide the counts or the properties from assistive technology. On coarse pointers and below 768 px the actions SHALL NOT be rendered; the row menu stays reachable by `.`, the Menu key, and the selection bar's Actions after a long press ticks the row (`bulk-actions` "One ticked task on touch"); the details are shown by the row's disclosure button on a coarse pointer from 768 px, and by → at every width (see "Expanded rows"). Every action writes through the same path as its keyboard equivalent, so it works offline and converges per field. A viewer's row SHALL offer Show details only.

#### Scenario: Reveal on hover
- **WHEN** the pointer enters a row with two comments on a 1280 px screen
- **THEN** Edit, Schedule, Priority and More appear in a floating cluster at the row's right edge, the "2" beside the title stays, and the title does not move

#### Scenario: Edit from the row
- **WHEN** the user points at "Call the plumber" in a project on a 1280 px screen and activates Edit
- **THEN** the row's title becomes the inline editor with the caret at its end and the Date, Priority, Labels and Project bar under it, exactly as `F2` on that row would, and the task does not open

#### Scenario: A list without the inline editor
- **WHEN** the pointer enters a row of a saved view on a 1280 px screen
- **THEN** Show details, Schedule, Priority and More appear, and → still shows the details

#### Scenario: Reveal on focus
- **WHEN** the user presses `j` to focus a row's open control and then Tab
- **THEN** after `j` no action is shown and the whole title is visible; after Tab focus is on Edit and the four actions are visible, Tab moves on to Schedule, Priority and More, Shift+Tab returns to the open control and hides them, and `j` from the open control skips them

#### Scenario: The cursor beside the docked task
- **WHEN** the Inbox at 1280 px docks the task under the cursor and the user moves the cursor with `j` to a row whose title takes two lines
- **THEN** no action covers that row's title while the pointer is elsewhere

#### Scenario: Schedule from the row
- **WHEN** the user activates Schedule on a row and picks Tomorrow
- **THEN** the task is due tomorrow, the row re-sorts or stays as the view requires, and a toast offers Undo, exactly as Tomorrow in the task panel's When popover would

#### Scenario: Repeat from the row
- **WHEN** the user activates Schedule on a row due Thursday, chooses the Repeat tab and picks Every week on Thursday
- **THEN** the task repeats every Thursday, its due date is unchanged, the task does not open, and a toast offers Undo

#### Scenario: Priority from the row
- **WHEN** the user activates Priority and chooses P1 while offline
- **THEN** the checkbox ring turns P1 at once and the change reaches other devices after the next sync

#### Scenario: Touch screen
- **WHEN** a row is shown on a coarse pointer at 1024 px
- **THEN** no action buttons are rendered, the counts stay, and a long press selects the row so its actions are in the phone bar (bulk-actions "Select with a pointer or on touch")

#### Scenario: Focus not obscured
- **WHEN** the focused More button of the last visible row sits under where a toast appears, and a toast appears
- **THEN** the list scrolls or the toast is placed so that the whole button stays visible

#### Scenario: Viewer of a shared project
- **WHEN** the user is a viewer and hovers a row
- **THEN** only Show details appears, because the row has no edits to offer

#### Scenario: Reveal on a narrow row
- **WHEN** the pointer enters a two-line row of a list 30 rem wide on a 1100 px screen
- **THEN** the cluster appears over the end of the title's first line, the title does not move or rewrap, and the row's height does not change

#### Scenario: Hover over the docked task's row
- **WHEN** the Inbox at 1440 px shows "Pay rent" beside the list and the pointer moves over its row
- **THEN** the row's actions appear as on any other row, and they hide again when the pointer leaves (GitHub issue #3724)

### Requirement: One row on the board, in Plan and in the review screens
Board cards, the compact rows of Plan and the calendar's day lists, and the rows of the weekly review walk, the Daily check, the Monthly look and Close the day SHALL render from the one row component in one of three shapes (row, card, compact) and SHALL follow the same metadata language, tone rules and omission table. A card SHALL show the time or countdown first in its line instead of a column. A compact row SHALL show the time, the title, the estimate and the priority ring only. Nothing else SHALL draw a task row.

#### Scenario: Card content
- **WHEN** a task with a date and time, three labels, an estimate and two comments is shown as a card
- **THEN** the card shows the title, then "10:00 · 1h" in the muted colour with the time first, two label chips and "+1", and the comment count at the end of the line, and nothing else

#### Scenario: Plan row
- **WHEN** a task due Thursday at 08:30 with a 15-minute estimate and priority P2 is shown in the Plan's Thursday column
- **THEN** the compact row shows "08:30", the title, "15m" and the P2 ring, no date words and no project

#### Scenario: Close the day rows
- **WHEN** Close the day lists the day's unfinished tasks
- **THEN** each row has the same column, line and chips as in Today, with the decision controls after it

### Requirement: List reflow
When a local action changes which rows a visible list shows or where they sit (completion, reschedule, drag and drop, a bulk action, Undo, a drop on the sidebar), the list SHALL animate rows that stay to their new places and fade in rows that arrive, within the moment duration, using the browser's view transition and no library. The list SHALL animate at most a bounded number of rows (the rows on screen, never more than 40); a change that affects more rows, a change that arrives from sync or another device, a change while a text field in the list has focus, and every change under reduced motion SHALL apply instantly with no transition. In a browser without view transitions the list SHALL update instantly and work the same. A transition SHALL never delay the write it accompanies, and a new change during a running transition SHALL cut the running one short rather than wait.

#### Scenario: Reschedule in Today
- **WHEN** the user presses the schedule key on a task in Today and picks Tomorrow
- **THEN** the task's row fades out, the rows below slide up to close the gap, and the Today count changes at the same moment

#### Scenario: Drag to another section
- **WHEN** the user drops a row into another section of a project list
- **THEN** the row travels to its new place and the rows of both sections slide to make and close room

#### Scenario: Sync batch applies instantly
- **WHEN** another device reschedules five tasks and the batch arrives while Today is open
- **THEN** the list shows the new state without any row movement animation

#### Scenario: Too many rows
- **WHEN** a bulk action moves 60 tasks out of the open list
- **THEN** the list updates instantly with no transition

#### Scenario: Browser without the API
- **WHEN** the list is used in a browser that lacks view transitions and the user reschedules a task
- **THEN** the task moves at once and nothing else differs

#### Scenario: Typing is never interrupted
- **WHEN** the user is editing a title in place and a drag elsewhere in the list drops
- **THEN** the list updates instantly and the title field keeps focus and its caret

### Requirement: Words for tasks that are late
The web app, the Daily check, the Today display, the weekly review and the digest SHALL NOT use the word "overdue" or its translations for the user's tasks. A group of tasks whose day has passed SHALL be called "Earlier"; a count of them "n from earlier"; a sentence about them "still open from earlier". Measurements keep their words: Statistics' "completed late" and "slipped", and the deadline countdown's "nd over". On Today grouped by deadline, the group of the day's tasks whose deadline has passed SHALL be called "Deadline passed", because Earlier is already Today's first group (OpenSpec `builtin-view-options` "What each view keeps"); every other deadline grouping calls it Earlier. The filter query keyword `overdue` and the REST API are unchanged. The one exception is the project health word Overdue (statistics "Project health"): it names the state of a project on All projects, not a group or count of the user's tasks. The words SHALL be translated in every interface language and checked by the translation check.

#### Scenario: Daily check
- **WHEN** the Daily check lists two tasks due before today
- **THEN** their group is labelled "Earlier" and nothing on the page reads "overdue"

#### Scenario: Weekly review's Look back
- **WHEN** Look back shows two tasks due before today
- **THEN** its note reads "2 from earlier" and the step reads as done once both have a new date or are completed

#### Scenario: Carry over in Close the day
- **WHEN** Carry over lists a task that was due on Monday
- **THEN** its row shows Monday's date in the danger tone and the step's text says "still open from earlier", not "overdue"

#### Scenario: Statistics keep their measurements
- **WHEN** Statistics shows "completed late 3" and "slipped 2"
- **THEN** both words are unchanged

#### Scenario: Query keyword unchanged
- **WHEN** the user enters `overdue & #Home` in the Filter view
- **THEN** the query runs as before and the results page's group labels do not read "Overdue"

#### Scenario: Project health is the exception
- **WHEN** a project has an open task due before today
- **THEN** All projects reads "Overdue · 1 late" for it, while Today, the Daily check and the weekly review still call that task's group "Earlier"

### Requirement: Phone header actions
Below 768 px a list SHALL show its actions in the shell's bar and its overflow menu, never as a row of controls between the bar and the quick add, so the rule "Nothing between the header and the list" holds at every width. The bar SHALL show at most two visible actions: Process the Inbox in the Inbox, the Ask action in Today when the assistant is available, and the page's display options; Display mode, "Select tasks", "Filter…", the quick filters and the rest SHALL be in the overflow, so the bar has no Filter button and the title has that room. A group of choices in the overflow (a project's Layout) SHALL be one item showing the current choice as its line and opening the choices, so the page's own items take one short group before the project's actions. In Upcoming and a project, "Filter…" SHALL open the list's Filter menu as a sheet (OpenSpec `filter-queries`, "Quick filters menu"), whose first choices are the quick filters the person shows, and give focus back to the overflow's button when it closes; there the quick filters SHALL NOT be repeated in the overflow. Elsewhere the quick filters the person shows SHALL be reached from the overflow under "Filter by duration", in their order, each a checkable item reached with the menu's keyboard model, with the active one checked; choosing one SHALL close the menu and return focus to its button. The Inbox SHALL have no subtitle: its planned tasks without a project are the last group of its list (OpenSpec `web-app`, "Standard views"). An active duration filter SHALL show as one chip in the bar, not above the list: the filter icon and a clear mark in the accent-soft tone, at most 48 px wide and at least 44 px high to the touch, named "Clear filter" and preceded by the filter's name for assistive technology; activating it SHALL clear the filter. From 768 px the header SHALL keep its Filter action and the chip with the filter's name. The filter is a per-device choice applied to local data, so this is presentation only: it writes nothing, behaves the same offline and needs no convergence.

#### Scenario: Today on a phone
- **WHEN** Today with ten tasks opens on a 390×844 phone
- **THEN** the only chrome above the first task is the bar, Today's head (the title, the date line and the briefing) and the quick add, Display mode is in the bar's overflow, and at least four tasks are visible without scrolling

#### Scenario: Inbox on a phone
- **WHEN** the Inbox with eight tasks and three planned tasks without a project opens on a phone
- **THEN** the bar shows "Process" as a visible action, the Inbox's count once in its head ("8 to sort"), no subtitle, and no row of controls under it; the three planned tasks are the folded group at the end of the list

#### Scenario: A project on a small phone
- **WHEN** a project opens on a 360 px screen with no filter on
- **THEN** the bar shows the menu button, the project's name, Display options and the project menu, and no Filter button

#### Scenario: A project's menu on a phone
- **WHEN** the user opens the project menu in the bar of a project shown as a list on a 390 px phone
- **THEN** it starts with Layout (its line reading "List"), Add a note, Select tasks, Display options and Filter…, then Share project and the project's actions, with no list of layouts or quick filters of its own; choosing Layout shows List, Board, Timeline and Calendar with List checked

#### Scenario: Filter chip in the bar
- **WHEN** the user opens the menu in the bar of a project on a phone, chooses "Filter…" and picks "Quick wins"
- **THEN** the list is filtered, one chip with the filter icon and a clear mark appears in the bar, and the first task keeps its place under the quick add

#### Scenario: Filter by keyboard
- **WHEN** the user focuses the project menu's button on a 360 px screen, presses Enter, types "fil", presses Enter, then types "quick" and presses Enter
- **THEN** the Filter menu opens with "Quick wins" among its first choices, focus is on "Quick wins" after typing, and the list is filtered after Enter

#### Scenario: Clear from the bar
- **WHEN** "Quick wins" is on in a project on a phone and the user taps the chip in the bar
- **THEN** the filter is cleared, the chip is gone and the Filter menu shows no choice checked

#### Scenario: Upcoming's query filter
- **WHEN** the user opens the bar's menu on Upcoming on a phone, chooses "Filter…" and then "Custom…"
- **THEN** the Filter sheet shows the query step with focus in the query field, and closing it puts focus on the menu's button

#### Scenario: Wider screens
- **WHEN** a project is open on a 1280 px screen and "Quick wins" is on
- **THEN** the header shows the Filter action and a "Quick wins" chip with a clear control, and the project menu has no "Filter by duration" group

### Requirement: Swipe actions on rows
On a touch screen a task row SHALL offer two swipe actions: swiped right it completes the task (reopens it in Completed); swiped left it opens a Schedule sheet with Today, Tomorrow, Next week, Pick a day and Someday. A swipe SHALL take the row only after the finger has moved 12 px horizontally with less than 8 px of vertical movement, so a vertical scroll never moves a row. While the finger moves the row SHALL translate up to 120 px and show the action's edge as a soft tint with its icon and word; the action SHALL be named at 64 px, fire at 96 px or on a release faster than 0.5 px per ms past 64 px, and be cancelled, with the row returning within the ui duration, when the finger releases or returns under 32 px. A completed swipe SHALL run the completion feedback and SHALL offer the same Undo as a tap on the checkbox. Every swipe action SHALL also be the first items of the row's menu ("Complete", "Schedule…"), so no action needs a gesture. Rows SHALL NOT swipe while any row is ticked, when the user cannot edit the task, in the Trash, on board cards and calendar blocks, while the inline editor is open, or with a fine pointer. A long press without movement SHALL still start the drag. The first time a touch device shows a list with a swipeable row the first row SHALL peek 40 px to the right and back once (not under reduced motion) and a toast SHALL say what swiping does; the cue SHALL run once per device. Each action is the same local operation as its menu item, so it works offline and converges like any other edit.

#### Scenario: Swipe right completes
- **WHEN** the user drags a Today row 100 px to the right and lifts the finger
- **THEN** the task is completed with the completion feedback, the Undo toast appears, and the counts update

#### Scenario: Short pull cancels
- **WHEN** the user drags a row 50 px to the right and lets go
- **THEN** the row returns to its place and nothing changes

#### Scenario: Flick commits
- **WHEN** the user flicks a row to the right, releasing at 70 px after a fast move
- **THEN** the task is completed as with a full pull

#### Scenario: Swipe left schedules
- **WHEN** the user drags a row 100 px to the left and lifts, then taps Tomorrow in the sheet
- **THEN** the task's do-on date is tomorrow, the row re-sorts or leaves the view, and Undo is offered

#### Scenario: Vertical scroll is never a swipe
- **WHEN** the user drags a finger 30 px down and 10 px sideways over a row
- **THEN** the list scrolls and the row does not move

#### Scenario: No swipe during a selection
- **WHEN** two rows are ticked and the user drags a third row to the right
- **THEN** the row does not move and the list scrolls or nothing happens, and the row's checkbox ticks it on tap

#### Scenario: The menu has the same actions
- **WHEN** a touch user opens a row's menu
- **THEN** its first items are Complete and Schedule…, which do what the two swipes do

#### Scenario: Viewer cannot swipe
- **WHEN** a member with the viewer role drags a row of a shared project to the right
- **THEN** the row does not move and the task stays open

#### Scenario: Offline swipe
- **WHEN** the device is offline and the user swipes a row right
- **THEN** the task is completed at once, the op is queued, and other devices converge on the completed state after sync

#### Scenario: The cue runs once
- **WHEN** a touch device shows its first list with tasks
- **THEN** the first row peeks right and back once and a toast explains the two swipes, and no later list on that device shows the cue

#### Scenario: Reduced motion cue
- **WHEN** reduced motion is requested on a device that has not seen the cue
- **THEN** the toast is shown and no row moves

### Requirement: Expanded rows
A task list row SHALL be able to show the task's details directly under it, inside the list, and hide them again, without opening the task page. This SHALL apply to the list layout of Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned, projects, labels, places, the Filter view and saved views; board cards, the timeline, calendar and Plan rows, the review screens, Close the day and dashboards SHALL NOT expand. With a row selected, → SHALL unfold its subtasks when they are folded and otherwise show its details; ← SHALL hide its details when shown, otherwise fold its subtasks, otherwise select its parent; Esc SHALL hide the details after closing any picker or panel and before clearing the selection; Enter SHALL still open the task page and Space SHALL still tick. On a fine pointer from 768 px the revealed actions SHALL offer Show details (Hide details while shown); on a coarse pointer from 768 px every row SHALL end with a disclosure button with a target of at least 44 by 44 CSS pixels, which a tap toggles and which SHALL NOT open the task, while a horizontal drag starting on it remains the row's swipe. Below 768 px a row SHALL have no disclosure button: a tap on the row opens the task, which shows everything the details would, and → and the "Expand the row" choice of "Click a task to" still expand it. A row whose details are shown SHALL end with the disclosure button as Hide details at every width, so details opened with the keyboard, by a click or before the window narrowed can always be closed with the pointer. The details SHALL be indented under the title, on the row's own surface with no border, and SHALL show, in this order: the notes rendered and clamped to about four lines with Show more and Show less when longer; the task's facts in the task panel's words, only those with a value (do date, evening, repeat, deadline, start, reminders, project, section, parent, origin, location, priority, estimate, labels, assignee, blocked by, blocks); the subtasks with their checkboxes, unless the list already shows them as rows under the task; the comment and attachment counts; and Open task. Ticking a subtask there SHALL be the only change made in place and SHALL write the same operation as on the task page, so it works offline and converges per field; viewers of a shared project SHALL see the checkboxes disabled. At most one row of a list SHALL be expanded: expanding another row SHALL hide the first, and moving the cursor SHALL NOT. The expanded row SHALL be kept only while the list is shown: leaving it or reloading SHALL hide it, and nothing SHALL be stored or synced. Ticking SHALL NOT change it; no row SHALL show details while a drag runs or while it is edited in place; a completed row that leaves takes its details with it. The row's open control and the disclosure SHALL expose `aria-expanded` and control the details, a group named after the task; → and ← SHALL leave focus on the row; Tab SHALL reach the details' controls after the row's own. The details SHALL fade in within the ui duration, and appear without motion under reduced motion. Only the expanded row SHALL load the details, and opening or closing them SHALL re-render only the rows that change.

#### Scenario: Expand with the keyboard
- **WHEN** Today lists "Pay rent" with notes and two labels, the user selects it with `j` and presses →
- **THEN** its notes, its facts and Open task appear under the row, focus stays on the row, and its open control is announced as expanded

#### Scenario: Collapse with the keyboard
- **WHEN** the details of the selected row are shown and the user presses ←
- **THEN** the details are hidden and the selection stays on the row

#### Scenario: Folded subtasks first
- **WHEN** a project row has folded subtasks and the user presses → twice
- **THEN** the first press shows the subtask rows and the second shows the details, which leave out the subtask list because the rows are shown

#### Scenario: Esc hides the details
- **WHEN** the details of the selected row are shown, no picker or panel is open, and the user presses Esc
- **THEN** the details are hidden and the row stays selected; a second Esc clears the selection

#### Scenario: Tap on a touch tablet
- **WHEN** an Inbox row on an 820 px wide touch screen is tapped on its disclosure button
- **THEN** the details open under it, the task page does not open, and a second tap hides them

#### Scenario: Tap on a phone
- **WHEN** the Inbox is shown at 360 px on a touch screen and a row is tapped
- **THEN** the task opens; no row has a Show details button, and a row ends with its date or other end cell and its grip

#### Scenario: An expanded row in a window that narrows
- **WHEN** a row's details are shown at 900 px and the window is narrowed to 600 px
- **THEN** the details stay, and the row ends with Hide details, which closes them

#### Scenario: Swipe still works
- **WHEN** on a touch screen the user drags a row 100 px to the right starting on its disclosure button
- **THEN** the task is completed as with any swipe and the details do not open

#### Scenario: Show details on hover
- **WHEN** the pointer is over a row on a 1280 px screen and the user clicks Show details in the revealed actions
- **THEN** the details open under the row and the action now reads Hide details

#### Scenario: Tick a subtask in place
- **WHEN** the details of a task in Today show its subtasks and the user ticks the first one while offline
- **THEN** the subtask is completed at once, the row's progress count updates, and other devices converge on it after the next sync

#### Scenario: One at a time
- **WHEN** the details of one row are shown and the user expands another row
- **THEN** the first row's details are hidden and the second row's are shown

#### Scenario: Long notes
- **WHEN** a task's notes are twenty lines long and its details are shown
- **THEN** about four lines are shown with Show more, which shows the rest in place

#### Scenario: Not remembered
- **WHEN** a row's details are shown and the user goes to another list and back
- **THEN** no row is expanded and nothing was written to the device's data or synced

#### Scenario: Viewer
- **WHEN** a viewer of a shared project expands a task with subtasks
- **THEN** the details show the subtasks with disabled checkboxes and no fact can be edited

#### Scenario: Drag
- **WHEN** a row's details are shown and the user starts dragging any row of the list
- **THEN** the details are hidden while the drag runs and the drop zones are those of one-line rows

#### Scenario: Board
- **WHEN** a project is shown as a board and the user presses → with a card selected
- **THEN** the selection moves to the next column and no card expands

#### Scenario: Reduced motion
- **WHEN** reduced motion is requested and the user presses →
- **THEN** the details appear at once without fading

### Requirement: Quick add stays reachable in long lists
From 768 px wide, except on a phone held in landscape (a coarse pointer under 500 px tall), wherever the floating Add button is not shown, a list page's quick add SHALL stay visible directly under the page header while the list scrolls under it, on the page surface with its bottom border, so a new task can be added at any scroll position without scrolling back up. It SHALL be the same row as before, not an extra one, and SHALL never cover a focused row, the selection bar or a toast; focused rows SHALL scroll into view below it, counting it only while it is pinned. Below 768 px, and on a landscape phone, the quick add SHALL scroll with the list as before, the floating Add button being the always reachable add control. Section add rows and board columns SHALL NOT stick. This is presentation only and behaves the same offline.

#### Scenario: Add after scrolling down
- **WHEN** on a 1280 × 800 window the user scrolls a project with 80 tasks to its end
- **THEN** the quick add is still visible under the page header, and clicking it and adding a task needs no scroll

#### Scenario: Focused row not covered
- **WHEN** the list is scrolled and the user moves the focus with `k` to a row just under the stuck quick add
- **THEN** the row scrolls so that it is fully visible below the quick add

#### Scenario: Phone unchanged
- **WHEN** the same project is scrolled on a 390 × 844 screen
- **THEN** the quick add scrolls away with the list and the floating Add button stays visible

#### Scenario: Landscape phone leaves it unpinned
- **WHEN** the same project is scrolled on an 844 × 390 phone held in landscape
- **THEN** the quick add scrolls with the list, the page header takes only its own height, and the floating Add button is the way to add a task

### Requirement: A new task out of sight is announced
When a task added from a list page's quick add or a section's add row lands outside the visible part of the list, the app SHALL show a toast naming where it went ("Added to the bottom of {list}" or "Added to the top of {list}") with a Show action that scrolls the task into view and selects it. No toast SHALL be shown when the new row is visible, and the Inbox's note about a task that left the Inbox SHALL take precedence. This is presentation only and behaves the same offline.

#### Scenario: Added at the bottom of a long Inbox
- **WHEN** "Add new tasks" is at the bottom and the user adds a task to an Inbox of 60 tasks whose end is not visible
- **THEN** a toast says "Added to the bottom of Inbox", and Show scrolls to the new task and selects it

#### Scenario: Visible task
- **WHEN** the user adds a task to a project of five tasks that all fit on the screen
- **THEN** the new task appears and no toast is shown

### Requirement: Checkbox touch target
On a coarse pointer a task row's checkbox SHALL take taps within a square of at least 44 × 44 px around its circle, above the row's other parts, without changing the circle's visible size or the row's height, on every row that shows a checkbox (lists, Today, board cards, the Daily check and the Loop home).

#### Scenario: Slightly off tap
- **WHEN** at 390 px on a touch screen the user taps 8 px to the right of a task's circle on Today
- **THEN** the task is completed and the task does not open

#### Scenario: Row while animated
- **WHEN** the row's title is moving (the first-visit swipe hint) and the user taps 8 px outside the circle
- **THEN** the tap still completes the task

### Requirement: The title comes first on a narrow row
A narrow row's title SHALL keep the width its checkbox, time column, marks, phone cell and disclosure leave. On a row under 30 rem the origin SHALL show as its icon only, its words in its accessible name. On the phone row (under 768 px of screen and 40 rem of row) the origin SHALL be left to the row's details and the task page.

#### Scenario: Imported task on a phone
- **WHEN** a task imported from Todoist with a long title, a date and a repeat is shown at 390 px
- **THEN** the row shows the title up to its ellipsis, the repeat mark and the date, and nothing of its origin; its expanded details show the origin

#### Scenario: Inbox source line on a phone
- **WHEN** the Inbox shows an imported task at 390 px
- **THEN** the title takes the row, with no line under it for its source, and the origin is in the row's expanded details and on the task page

#### Scenario: Narrow list on a wide screen
- **WHEN** a list narrower than 30 rem on a 1280 px screen shows a task from a GitHub issue
- **THEN** its row ends with the link icon, a link whose name says it opens the source "o/r#7", while a 38 rem list still reads "o/r#7"

### Requirement: Long lists draw only what is in view
A task list SHALL let the browser skip the layout and paint of rows far from the viewport while keeping every row in the document, so keyboard navigation, find in page, drag and drop and assistive technology work on every row; a long list MAY draw its first rows in its first frame and the rest within the next frames, drawing the row the cursor is on at once, and SHALL never remove a drawn row to save work. One write (local or from sync) SHALL update the shared task data from the changed rows instead of reading every stored task again, SHALL draw again only the rows whose shown data changed and the groups that hold them, and completing a task SHALL show its tick in the frame of the click. With the 10,000-task account of the performance budgets, opening the 2,000-task project, completing a task in it, a cursor move, a search keystroke and an edit from another device SHALL stay within their budgets in `scripts/perf/budgets.json`. Only reading and drawing change, so offline behaviour and convergence are unchanged.

#### Scenario: Opening a 2,000-task project
- **WHEN** the user opens a project of 2,000 open tasks
- **THEN** the list is ready within the open-project budget, and pressing `End` then `k` reaches and selects the last rows

#### Scenario: Completing a task in a long list
- **WHEN** the user ticks a task in a 2,000-row list
- **THEN** the tick shows in the next frame, and the stored tasks are not read again in full

#### Scenario: Ticking several tasks in a row
- **WHEN** the user ticks one task after another in a 2,000-row list
- **THEN** each tick redraws the ticked row and its group, the other rows keep what they drew, and no tick waits for the list to work out all its rows again

### Requirement: List updates follow the changed rows
After a write (local or from sync), a task list, its groups and its row details (progress, blockers, the step a task waits for, habit streaks), Today's closed list, the sidebar's counts and the app badge SHALL be worked out from the rows that write changed rather than from every stored task, and SHALL show exactly what working them out from all tasks shows: the same rows in the same order and groups, the same counts and the same flow and closed-list state. A row SHALL compare only the details a write could have changed. Completing a task SHALL redraw the list once, when the task leaves the list's data; the end of the departing row's animation SHALL NOT redraw the list. A long list SHALL let the browser skip blocks of rows far from the viewport, each row keeping its block from one drawing to the next, without splitting the list: every row stays an item of the one list (or section list) that assistive technology announces. Only how the screen derives and draws local data changes, so this behaves the same offline and convergence is unchanged.

#### Scenario: A completion in a 2,000-row project
- **WHEN** the user completes a task in a project of 2,000 open tasks in a 10,000-task account
- **THEN** the list, the section count, the sidebar counts and the app badge show the task gone, as a full recomputation would, without going over the 10,000 tasks

#### Scenario: Random writes give the same lists as a full recomputation
- **WHEN** any sequence of creates, edits, completions, reopenings, moves, deletions and blocker changes is applied
- **THEN** after each write the incremental lists, groups, counts, flows and closed list equal those worked out from all tasks

#### Scenario: The departing row ends
- **WHEN** a completed row's departure animation ends
- **THEN** the row leaves the screen without the list drawing again

#### Scenario: Rows in blocks for assistive technology
- **WHEN** a section lists 2,000 tasks
- **THEN** a screen reader finds 2,000 items in that one named list, each with its Complete button

#### Scenario: Synced changes while offline
- **WHEN** a device comes back online and a sync page changes many tasks at once
- **THEN** the lists show the synced state, worked out in full when the change is too large to follow row by row

### Requirement: Printing a list
Printing a list page (the Inbox, Today, Upcoming, Anytime, Someday, Assigned to me, Completed, a project or a saved view in the list layout, a label, a location) with the browser's Print SHALL print the page's title with its line under it and the list as the screen shows it: its group headers in their order, its folded groups and parents still folded, subtasks indented, and each row with its checkbox as an empty circle, its time, its whole title, its marks and the properties of its column (the date, the project when the list shows projects, the labels) on any page at least as wide as A4 or Letter with the browser's default margins. Nothing else SHALL be printed: no sidebar, bar, tab bar, quick add, page, group or row action, drag handle, toast, assistant, panel or open overlay. The printout SHALL be black text on white in every theme, high contrast and custom theme included, without fills, tints or shadows; the priority colours of the checkbox and the priority mark MAY stay. Every row of the list SHALL be printed, over as many pages as it takes, none cut by the screen's scrolling area or skipped because it was off screen; a row SHALL NOT be split across two pages and a group header SHALL be kept on the page of its first row. The list's menu (the page header's "…", the Inbox menu, the label menu, and the project menu and a saved view's menu in the list layout) SHALL end with "Print…", which opens the same print once the menu has closed; inside the Android or iOS app, whose web view does not print, the item SHALL be left out. Printing reads only what the screen shows, writes nothing and works offline.

#### Scenario: Printing Today in a dark theme
- **WHEN** the user, in the dark theme, presses Ctrl+P on Today with three tasks under Earlier and twelve under Today
- **THEN** the print shows "Today" with its date, "Earlier" and "Today" with their counts and the rows beneath them in black on white, and no sidebar, quick add, action button or dark fill

#### Scenario: A long project over several pages
- **WHEN** the user prints a project of 60 tasks in two sections, one task with two subtasks
- **THEN** every task is printed, over the pages it takes, each section header on the page of its first row, the subtasks indented under their parent, and no row split between two pages

#### Scenario: Folded groups stay folded
- **WHEN** the user prints Today with Earlier folded
- **THEN** the print shows the "Earlier" header with its count and none of its rows

#### Scenario: Print… from the menu
- **WHEN** the user opens the "…" menu of Someday in the installed app and chooses "Print…"
- **THEN** the menu closes and the browser's print opens for Someday's list

#### Scenario: A row keeps its column on paper
- **WHEN** the user prints Upcoming on A4 paper and a task has a date, a project and the label "work"
- **THEN** its row shows the date, the project and "work" beside its title, as on a wide screen, not the phone's one-line row

### Requirement: Drop in a list without its own order
In a list that has no order of its own (Today unless grouped by Project, Upcoming, Anytime, Someday, Assigned to me, a filter), a dragged task released on one of the list's rows, or in Upcoming on the day the task is already on, SHALL write nothing and SHALL show the short notice "Lists sorted by date or priority keep their order." without an Undo. Drops on the sidebar's projects, the Inbox, labels and Today, and in Upcoming on another day, SHALL work as before, and the touch grip SHALL keep its jobs.

#### Scenario: Drop among Today's rows
- **WHEN** Today is not grouped by Project and the user drags "Call Ada" onto the row "Pay rent"
- **THEN** nothing is written and the notice says the list keeps its order

#### Scenario: Drop on the same day in Upcoming
- **WHEN** the user drags a task due on 22 October onto the 22 October group in Upcoming
- **THEN** nothing is written and the notice says the list keeps its order, without Undo

#### Scenario: Drop on another day still moves it
- **WHEN** the user drags the same task onto the 24 October group
- **THEN** its date moves to 24 October with an Undo, as before

### Requirement: Row controls on touch do not overlap
On a coarse pointer the controls of a task row (the fold arrow of a task with subtasks, the checkbox, the open control that is the row's title and facts, the disclosure button where the row has one, and the grip) SHALL each take taps in an area of at least 44 by 44 CSS pixels, and no two of these areas, nor a row control's area and a control of the section header or the page header above the row, SHALL overlap by more than 4 CSS pixels on both axes. A tap SHALL act on the control whose area it is in. The fold arrow's area SHALL end where the checkbox's begins and reach back over the row's indent and the page's gutter; the grip's area SHALL lie inside the row, on the title's first line with the row's other controls. The checkbox and the start of the title SHALL NOT move, so the checkboxes of every list stay aligned; the fold arrow and the grip SHALL move by no more than 4 CSS pixels sideways, and the title SHALL lose no more than 4 CSS pixels of width to them. Where a row has both a disclosure button and a grip, the two SHALL stand far enough apart for their areas. A pressed control SHALL show its pressed colour as a 28 px circle around its glyph, wherever the glyph sits in its area. Nothing here changes what a control does or writes, so it is the same offline.

#### Scenario: Fold arrow beside the checkbox
- **WHEN** a project at 360 px on a touch screen shows a task with subtasks, and the user taps 8 px to the left of the fold arrow, then 8 px to the left of the checkbox's circle
- **THEN** the first tap folds the subtasks and completes nothing, and the second completes the task and folds nothing

#### Scenario: Grip under a section header
- **WHEN** the first row of a project section at 360 px is shown under the section's header with its Add a task button
- **THEN** the grip is level with the row's title, its area starts at the row's top edge, and a tap at the bottom of the Add a task button adds a task and selects nothing

#### Scenario: Disclosure beside the grip
- **WHEN** a row on an 820 px wide touch screen ends with its disclosure button and its grip, and the user taps the right-hand edge of the disclosure's area
- **THEN** the details open and the row is not selected

#### Scenario: Pressed fold arrow
- **WHEN** a finger is on the fold arrow of a row
- **THEN** a 28 px circle in the selected colour surrounds the arrow's glyph, the arrow is not dimmed and the row is not tinted

### Requirement: Add field hint on a phone
Below 768 px the hint in a list's add field and in a section's add line SHALL be the short "Add a task…", so it fits the field's one line at 360 px in every interface language; from 768 px the hint SHALL name where the task goes, as before ("Add a task to Home renovation…", "Add a task for today…"). The field's accessible name SHALL NOT change with the width, and where the task goes SHALL NOT change: it is the list or section the field belongs to.

#### Scenario: Long project name on a phone
- **WHEN** the project "Home renovation with a rather long project name" is shown at 360 px
- **THEN** the add field reads "Add a task…" on one line and a task typed there is added to that project

#### Scenario: Wide screen
- **WHEN** the same project is shown at 1280 px
- **THEN** the add field reads "Add a task to Home renovation with a rather long project name…"

### Requirement: Titles on a phone outside the task row
On a screen narrower than 768 px, the lists that name a task or a note with a row of their own SHALL show its title by the task row's rule: on one line when it fits, on two when it is longer, ending with an ellipsis after two; while the user's Show full task titles preference is on, on as many lines as it takes. These lists are: the Notes list; the focused day's list under the Month; the Week's day lists, with their repeating occurrences and the checklist of a block; the Plan's days; the task lists of Close the day (What got done, What moves, Tomorrow's first thing); and the names of the command bar's results. The rule reads the preference the device already holds, so it applies offline and follows the preference when it arrives by sync; it writes nothing.

A row whose title fits on one line SHALL keep the height it had, at least 44 px where it is a touch target, and a longer title SHALL add the height of its extra lines only. What stands beside the title (the time, the estimate, the priority, a span's day, a checkbox, a radio mark, a row's menu) SHALL stay on the title's first line, at the same horizontal position and size as on a one-line row, and SHALL NOT overlap the title. A project's name beside a title in Close the day SHALL take at most a third of the line. The whole title SHALL stay the row's accessible name.

A row whose height or shape is fixed by its place SHALL keep one line at every width: a block in the time grid of Day and Week and a row of the all-day lane above it, a row in a Month cell or in a Plan column, a deadline marker, a calendar event, the selected task's chip in the command bar, and a result in a list long enough to be drawn in a window of fixed rows. From 768 px every list named here SHALL be as it was: one line and an ellipsis, with or without the preference.

#### Scenario: A long title in the Week on a phone
- **WHEN** the Week on a 360 px phone lists "Send the signed contract back to the landlord with the inventory list attached" at 16:00 with an estimate of 20 minutes
- **THEN** the title is on two lines ending with an ellipsis, "16:00" and "20m" are beside its first line, and the row above it with a short title is 44 px tall

#### Scenario: The focused day under the Month
- **WHEN** the user taps a day on the Month at 360 px whose tasks include one with a long title and priority 2
- **THEN** that row shows the title on two lines with the time before and the priority after its first line, and the other rows are 44 px tall

#### Scenario: Close the day with a long project name
- **WHEN** What got done at 360 px lists "Compare the three kitchen quotes line by line" of the project "Home renovation with a rather long project name"
- **THEN** the title reads on two lines beside the check mark, and the project's name is cut within a third of the line

#### Scenario: A search result
- **WHEN** the user types "venue" in the command bar on a 360 px phone and a task "Book the venue for the autumn team dinner before the deposit deadline passes" matches
- **THEN** the result shows the title on two lines and "Inbox · Tomorrow 09:30" on one line under it, and a result with a short name is one line and 44 px tall

#### Scenario: Show full task titles
- **WHEN** the preference is on and the Plan on a 360 px phone lists a task whose title needs four lines
- **THEN** the row shows all four lines with its time beside the first, and the same row in a Plan column at 1280 px is one line

#### Scenario: The preference changed offline
- **WHEN** the user turns Show full task titles on while offline with the Notes list open on a phone
- **THEN** the titles show in full at once, and the user's other phone shows them in full after sync without a reload

#### Scenario: A fixed row keeps one line
- **WHEN** the Day's time grid on a 360 px phone holds a 30-minute task with a long title
- **THEN** its block keeps its height and shows the title on one line

#### Scenario: A wide screen
- **WHEN** the same lists are opened at 768 px and at 1280 px
- **THEN** every title is on one line ending with an ellipsis when it is cut, and no row's height or position differs from before this change

### Requirement: A day page opens with its briefing
Today and Upcoming SHALL draw nothing below the shell until everything their briefing is worded from has been read from the device: the tasks, the cached notifications, the review row and the account's preferences, including the one that hides the briefing. The briefing SHALL NOT be drawn from a part of them and completed later, and a hidden briefing SHALL NOT be drawn at all. The reads are local and asked for together, so the page SHALL NOT wait for the network and SHALL open the same way offline. With the seeded account on a device that has finished its first sync, the layout shift of Today from navigation to idle SHALL stay below 0.1 at 360, 390 and 768 px, on a cold load and on a navigation inside the app. A change that arrives later (a reply brought by a sync, a task completed on another device) updates the briefing as it updates the list; it converges like any other synced change and is not part of this requirement. This is presentation only: it writes nothing.

#### Scenario: Replies are part of the first sentence
- **WHEN** Today opens at 360 px on a device whose cache holds two unread replies and one late task
- **THEN** the first thing drawn is the title, "Two things matter today." with the late task and "2 replies are waiting", and the list under it, and none of them moves afterwards

#### Scenario: The notifications answer last
- **WHEN** the tasks have been read and the notifications have not
- **THEN** the page shows nothing below the shell, and the title, the briefing and the rows appear together when the notifications are read

#### Scenario: Hidden briefing
- **WHEN** Upcoming opens on an account that chose Hide briefing
- **THEN** the rows are never shown with a briefing above them

#### Scenario: Offline
- **WHEN** Today opens with the server unreachable
- **THEN** it is drawn from the device's rows as soon as they are read, with the replies the device last cached

#### Scenario: A list without a briefing
- **WHEN** the Inbox or a project opens
- **THEN** it waits for nothing more than before

#### Scenario: A reply arrives later
- **WHEN** Today is open and a sync brings a new unread reply
- **THEN** the briefing names it, as before

### Requirement: A row rises while it is held
On a touch device, a task row or sidebar row held for a long press SHALL visibly rise towards its dragged look before the drag starts, and SHALL settle back when the finger lifts early. Under reduced motion it SHALL only show the hold tint. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: An early release
- **WHEN** a person holds a row for 250 ms and lifts the finger
- **THEN** the row settles back and no drag starts

### Requirement: Separators between task groups

The main on-screen desktop task lists in built-in views, projects, labels, and saved and ad hoc filters SHALL draw a decorative hairline in the theme's soft border colour between adjacent visible top-level task groups. Detailed rows SHALL show the line at any desktop pane width. One line rows SHALL show it from 40 rem of row width. Within each list section, a top-level task and its visible descendants SHALL form one group. The first group in a section and rows within a group SHALL have no group separator. Phone lists SHALL retain their own dividers. The hairline SHALL follow the actual task row width, add no space or focus target, and require no user setting.

#### Scenario: Adjacent tasks in a wide list
- **WHEN** a wide list section shows two top-level tasks in One line or Detailed
- **THEN** one hairline separates the two tasks and the section has no leading or trailing hairline

#### Scenario: An expanded parent and its descendants
- **WHEN** a top-level task shows its nested descendants before the next top-level task in the same section
- **THEN** one hairline appears after the last visible descendant and before the next top-level task, with no line between the parent and its descendants or between siblings

#### Scenario: A list changes while it is open
- **WHEN** the visible order changes because a user collapses a parent, changes a filter, or moves a task
- **THEN** the hairlines follow the current groups and the first task group of each visible section has no leading line

#### Scenario: A narrow pane on a wide screen
- **WHEN** a desktop row has less than 40 rem, such as beside an open task details panel
- **THEN** the group separator appears in Detailed and stays hidden in One line

#### Scenario: Phone layout
- **WHEN** the list uses the phone layout
- **THEN** its existing phone dividers are unchanged and the desktop group separator does not appear

### Requirement: Click a task to: the account's choice and the server's default
The account preference "Click a task to" in Settings → Appearance → Task details SHALL offer "Use the server default" (the initial value, naming the default it follows), "Select, then edit the title" and "Open details". It SHALL be stored in the synced user preferences, written through the op log, so a choice made offline applies at once on that device and reaches the account's other devices on sync, converging per field by last-writer-wins. An unknown stored value SHALL read as "Use the server default" and be kept.

These choices govern a mouse, trackpad or pen click with a fine pointer at a viewport width of at least 768 px on a task row's title or empty area in the task lists (the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels, places, board cards, the Filter view, saved views, Next and Waiting). Under "Select, then edit the title" a first click SHALL select the row (and show the task beside the list where the side panel or the Inbox's split shows it), and a separate click on the title of the row that was already selected SHALL edit the title in place where the list offers inline editing and the task is writable. Under "Open details" such a click SHALL open the task as Enter does (its page, or the side panel or the Inbox's split where they show) and SHALL never start an inline title edit. Under both choices, `F2` SHALL edit the title, Enter SHALL open the task, a double-click SHALL open the task's page, Shift and Ctrl/⌘ clicks and Select mode SHALL tick rows, and touch and narrower windows SHALL keep their own taps and gestures.

The calendar SHALL follow the same choice for a mouse, trackpad or pen click on a task in its Day, Week, Month and Plan (a block in the time grid, a row of the all-day lane, a multi-day bar, a row in a Month cell or a Plan column, a task inside a slot), in Calendar and in a project's Calendar layout alike. Under "Select, then edit the title" such a click SHALL select the task as before. Under "Open details" it SHALL select the task and open it as a double-click does (its page, or the dialog where "Open tasks: In a dialog" shows it); the second click of a double-click SHALL open nothing of its own. A click that ends a drag SHALL do neither. Touch keeps its own taps: a first tap selects and a second tap on the same task opens it.

The owner SHALL set the server's default in Settings → Server → Task lists, "Select, then edit the title" until set. Every account whose choice is "Use the server default" SHALL follow it; an account's own choice SHALL always win. A device SHALL keep the last default it read, so it follows the default without a connection.

The default SHALL be changed with `PUT /api/v1/settings/row-click` `{default}` (`select` or `open`), which requires a signed-in owner, is refused on a demo instance and is recorded as a `settings.changed` audit event. `GET /api/v1/auth/status` SHALL report it to signed-in callers as `rowClick: {default}`.

#### Scenario: The server default applies
- **WHEN** the owner sets Server → Task lists to "Open details" and a member who never chose clicks the title of "Pay rent" in Today with a mouse
- **THEN** the task opens as Enter opens it and no title field appears

#### Scenario: The account choice wins and follows the account
- **WHEN** the server default is "Open details" and a member chooses "Select, then edit the title" on a laptop, offline
- **THEN** a click on the laptop selects the row and a second click edits its title at once, and after both devices sync the member's phone and desktop follow the same choice

#### Scenario: Open details beside the side panel
- **WHEN** an account with "Open details" and the side panel clicks the title of "Call the bank", then clicks it again
- **THEN** the panel shows "Call the bank" and its title in the list never becomes a text field

#### Scenario: Back to the server default
- **WHEN** a member chooses "Use the server default" again
- **THEN** their clicks follow the server's default, now and after it changes

#### Scenario: Only the owner sets the default
- **WHEN** an admin or a member sends `PUT /api/v1/settings/row-click` `{"default": "open"}`
- **THEN** the server answers 403 and the default is unchanged; without a session or token it answers 401

#### Scenario: An unknown value is refused
- **WHEN** the owner sends `PUT /api/v1/settings/row-click` `{"default": "expand"}`
- **THEN** the server answers 400 `invalid_input` and the default is unchanged

#### Scenario: Open details in the calendar
- **WHEN** an account with "Open details" clicks the block of "Call the bank" in the calendar's Day, or its row in a project's Month
- **THEN** the task opens as a double-click opens it, without a second click

#### Scenario: Select in the calendar
- **WHEN** an account with "Select, then edit the title" clicks the block of "Call the bank" in Week
- **THEN** the block is selected and nothing opens, and a double-click opens the task

### Requirement: Touch title editing
On a touch screen of any width, without a fine pointer, a writable task or subtask row in a list SHALL turn its title into the compact editor when a left swipe is released at 48 px or more and below 96 px. A release at 96 px or more SHALL open Schedule, and a tap on the title SHALL still open the task. The compact editor SHALL show the title field with **Save** and **Cancel**, and the keyboard's return key SHALL read Done.

Each way of ending the edit SHALL do one thing:
- Return, Save, or a tap or click that starts outside the editor and outside the pickers it opened SHALL save the title.
- A finger or pen tap on another task row of the list SHALL do nothing else: it SHALL not open, tick or expand that row.
- A tap elsewhere (the tab bar, the add button, a toast, the header, the side panel) and a mouse or trackpad click SHALL save and then act as usual.
- A press outside that moves (a scroll or a swipe), a long press, a second finger, and a press released in a menu or sheet SHALL leave the editor open.
- **Cancel** SHALL discard the change.

While the on-screen keyboard is open, the editor with its **Save** and **Cancel** SHALL stay in view above it. The edit is the task's title operation, so it SHALL apply locally at once, work offline and converge per field like any title edit. Viewers SHALL get no swipe and no editor.

#### Scenario: On an iPad
- **WHEN** the user swipes "Order the tiles" 70 px to the left on a 1024 px touch screen and lifts the finger
- **THEN** the title becomes the compact editor in the row with the keyboard's return key reading Done, and the task does not open

#### Scenario: A tap outside saves
- **WHEN** the user is editing a title on a phone, changes it and taps another task's title
- **THEN** the new title is saved, the editor closes and the other task does not open

#### Scenario: A tap on the tab bar
- **WHEN** the user is editing a title on a phone, changes it and taps Today in the tab bar
- **THEN** the new title is saved and Today opens

#### Scenario: A trackpad click
- **WHEN** the user is editing a title on an iPad with a trackpad and clicks another task
- **THEN** the new title is saved and the click acts on the other task as it would without the editor

#### Scenario: A scroll keeps the edit
- **WHEN** the user is editing a title on a phone and scrolls the list
- **THEN** the editor stays open with the draft

#### Scenario: Return saves
- **WHEN** the user changes the title in the compact editor and presses Done on the keyboard
- **THEN** the title is saved and the editor closes

#### Scenario: Cancel
- **WHEN** the user changes the title in the compact editor and taps Cancel
- **THEN** the title is unchanged and the editor closes

#### Scenario: A subtask
- **WHEN** the user swipes a subtask a short way left on a phone, changes its title and taps outside
- **THEN** the subtask's title is saved and its parent is unchanged

#### Scenario: Above the keyboard
- **WHEN** the keyboard opens for the compact editor near the bottom of the list
- **THEN** the list scrolls so the field and its Save and Cancel sit above the keyboard

### Requirement: Edit and Open details from a row
In the lists that offer inline editing (the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places), the actions menu of one task (More, `.`, a right-click, a touch hold) SHALL hold, after Complete: **Edit**, named with `F2`, on a task the user may change; from 768 px wide, **Show details**, named with →, or **Hide details**, named with ←, while the details are shown under its row ("Expanded rows"); and **Open details**, named with Enter. A menu for several ticked tasks SHALL hold none of the three. Edit SHALL select the row and open the inline editor on it without opening the task: the editor of `F2` with a mouse, trackpad or pen on a fine pointer from 768 px, and otherwise the compact editor with visible Save and Cancel. Open details SHALL select the row and open the task as Enter on it does, following the account's "Open tasks" preference only: the side panel shows it (a task it already shows opens as its page); in the Inbox's split, and wherever no side panel shows tasks, its page opens.

While the side panel or the Inbox's split shows a task and the user starts an edit on another row (Edit, the menu, `F2`, a second click on a selected title) or opens that row's More, the row SHALL become the cursor and the shown task SHALL stay. It SHALL keep staying after the edit is saved or cancelled, until the cursor moves to another row, a row is clicked (a click on the selected row's empty area shows that row), or another task is opened there. Closing the side panel SHALL leave it closed, as `web-app` "Task details in a side panel" says; closing the Inbox's split SHALL clear the cursor, as `inbox-triage` "Inbox list and detail" requires. Neither preference ("Click a task to", "Open tasks") nor a click on a title, `F2`, Enter, the double-click, → or `a` SHALL change. Nothing of this is stored or synced: edits made in the editor write through the same operations as before, so they work offline and converge per field.

#### Scenario: Edit B while A stays in the side panel
- **WHEN** the side panel shows "Order the tiles", the user activates Edit on "Call the plumber", sets its date to tomorrow and presses Enter
- **THEN** "Call the plumber" is due tomorrow and selected, and the panel still shows "Order the tiles"

#### Scenario: The next cursor move follows again
- **WHEN** after that edit the user presses `j`
- **THEN** the cursor moves to the next row and the panel shows its task

#### Scenario: A click shows the edited row
- **WHEN** after that edit the user clicks the empty area of "Call the plumber"
- **THEN** the panel shows "Call the plumber" and no editor opens

#### Scenario: The Inbox's split
- **WHEN** the Inbox's split shows "Order the tiles" and the user opens More on "Call the plumber" and chooses Edit
- **THEN** the editor opens on "Call the plumber" and the split still shows "Order the tiles" until the cursor moves

#### Scenario: Open details follows Open tasks
- **WHEN** a member with "Open tasks: As a page" chooses Open details in the menu of "Call the plumber" in a project
- **THEN** the task's page opens; with "In a side panel" the side panel shows it instead

#### Scenario: Show details from the menu
- **WHEN** the user chooses Show details in a row's menu, then opens the menu again
- **THEN** the details show under the row and the item reads Hide details, which hides them

#### Scenario: On a phone
- **WHEN** the user holds a writable row on a 390 px touch screen
- **THEN** the menu holds Edit and Open details, and Edit opens the compact editor with Save and Cancel in the row

#### Scenario: A viewer
- **WHEN** a viewer of a shared project opens a row's menu
- **THEN** it holds Show details and Open details and no Edit

### Requirement: A new task that lands in another list
After a task is added from a list page's quick add outside the Inbox, when the new task does not show in that list (its line gave it another date or another project), the app SHALL show the toast "Added to {where}" with its day, its project or the Inbox, and an **Open** action that opens the task as its page with Esc going to its own list. The toast SHALL NOT take focus from the quick add and SHALL be replaced by the next add's toast. The Inbox's own note and the out-of-sight note of a row added to the same list SHALL stay as they are.

#### Scenario: Another project
- **WHEN** the user adds "Mow the lawn #Garden" from the quick add of the project "House"
- **THEN** the toast reads "Added to Garden" and Open opens "Mow the lawn"

#### Scenario: Same list
- **WHEN** the user adds a task that shows in the list in view
- **THEN** no "Added to" toast with Open appears

### Requirement: A task's link in its row
A task whose row shows no origin (it has none, or an import without a URL) and that has at least one link attachment of its own, not one on a comment, SHALL show its earliest link attachment (by creation time) in the row's trailing group and at the end of a card, where and as an origin with a URL shows: the link icon and the address's host without `www.`, quiet like the counts, with the attachment's name as its tooltip when it differs from the host. It SHALL be a link that opens the address in a new tab without passing the opener or the referrer, SHALL never open, select or drag the task, and SHALL be named "Open link <name>, <host>" when the attachment's name differs from the host it shows, else "Open link <host>", so the name holds the words the item shows (WCAG 2.5.3 Label in Name). Only an `http` or `https` address, as the device reads it after any decryption, SHALL be shown; any other address SHALL not be shown in the row. A row SHALL show at most one item at its end: the origin when it has one, else the link. The display option that hides the origin SHALL hide the link; a link SHALL count as an origin when the list decides whether its trailing group takes width; and the narrow-row rules of "The title comes first on a narrow row" SHALL apply to it as to an origin. It is display only: it writes nothing, shows offline from the device's rows at once, and follows the attachment as it syncs and converges.

#### Scenario: Open a link from the list
- **WHEN** a task "Review the mockup" without an origin has a link attachment "Mockup" to `https://design.example.com/m/1`, and the user clicks the link item at the end of its row
- **THEN** the page opens in a new tab without the referrer, the task does not open, and the item reads "design.example.com" with the tooltip "Mockup" and the name "Open link Mockup, design.example.com"

#### Scenario: The origin wins
- **WHEN** a task with the origin `{kind: "issue", provider: "github", id: "o/r#7", url: "https://github.com/o/r/issues/7"}` also has a link attachment
- **THEN** its row ends with the issue's item only, and the link is in the task's attachments

#### Scenario: Not every link shows
- **WHEN** a task's only links are one on a comment and one that decrypts on the device to `javascript:alert(1)`
- **THEN** its row ends with no link item

#### Scenario: Added offline
- **WHEN** the device is offline and the user adds a link with **Attach › Add a link…** to a task without an origin
- **THEN** its row shows the link at once, and the other devices show it after the next sync

#### Scenario: The columns line up
- **WHEN** the only task of a project list with something at its row's end has a link attachment and no origin
- **THEN** every row of the list keeps the trailing group's width, so the date column ends at the same place on every row

#### Scenario: The name holds what the item shows
- **WHEN** the accessibility gate checks a list whose row shows a link attachment named "Mockup" as "design.example.com"
- **THEN** the item's accessible name contains "design.example.com" and the gate reports no label-content-name-mismatch

### Requirement: A web address in a row's title reads short
In a task row, each `http` or `https` address in the title SHALL show as its host without `www.`, then `/…/` and its last path segment cut at 24 characters with an ellipsis, or the host alone when it has no path. Query and fragment SHALL be left out. The row's tooltip SHALL hold the full title, its accessible name SHALL be the text it shows and its description the full title. The stored title, editors, task page and panel, search, the CLI and exports keep the full text, and nothing is written.

#### Scenario: A long address
- **WHEN** a task is titled "Read https://example.com/a/very/long/path/that/does/not/fit/segmentsegmentsegmentsegment?ref=x"
- **THEN** its row shows "Read example.com/…/segmentsegmentsegmentseg…" on one line, and hovering the title shows the full title

#### Scenario: Host only
- **WHEN** a task is titled "Check https://www.example.org"
- **THEN** its row shows "Check example.org"

#### Scenario: Editing shows the address
- **WHEN** the user opens the inline editor on that row
- **THEN** the field holds the full address, and saving without a change writes nothing

#### Scenario: Search finds the full text
- **WHEN** the user searches for "segmentsegment"
- **THEN** the task is found, as before this change

#### Scenario: Screen reader
- **WHEN** a screen reader user reaches the row
- **THEN** the row is announced with the text it shows and described with the full title

### Requirement: A click selects the row, a second click edits its title
With a fine pointer at a viewport width of at least 768 px, a mouse, trackpad or pen press on the row followed by its click SHALL be the pointer path for selection and editing. Clicking the title or empty area of a previously unselected row SHALL select it with focus on the list. Where a task shows beside the list (the side panel of `web-app` "Task details in a side panel", the Inbox's split of `inbox-triage` "Inbox list and detail") the selected task SHALL show there. An explicit click can reopen a closed side panel as specified in `web-app`. A separate title click whose press began on the selected row SHALL edit it in place ("Inline title editing") where the list has the inline editor and the task is writable. Clicking the empty area of an already selected row otherwise leaves it selected, and shows it beside the list as a first click does. A row counts as selected by click, `j`/`k`, the arrow keys, returning from the task page, or opening from the panel.

This SHALL apply to the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places. Board cards, the Filter view, saved views, Next and Waiting SHALL select on a first click in the same way; a second click there SHALL change nothing. The calendar's Day, Week, Month and Plan, the timeline, dashboards, the review screens and Close the day keep their own clicks.

A double-click on a task row of those lists or a board card SHALL open the task's page, or the task dialog while "Open tasks: In a dialog" shows tasks there (as the calendar's double-click does; GitHub issue #3808), including when the side panel or the Inbox's split is shown, unless the account has switched off "Double-click opens the page" in Settings → Appearance → Task details: that switch, on by default and shown while Open tasks is In a side panel, is the synced `user_prefs.panel_page` ("never" when off), written as one op that works offline and converges by last-writer-wins; while it is off and the side panel is shown, a double-click SHALL show the task in the side panel and Enter on the task the panel already shows SHALL keep it there (GitHub issue #3311). The second click of a double-click SHALL do nothing of its own, so a double-click on a row that was not selected never shows a title field; a double-click on the selected row whose first click turned the title into a field SHALL open the page and close the field with nothing changed. A double-click on a row's controls (the checkbox, the chevron, the selection box, the revealed actions, the disclosure, the edit bar) SHALL keep their own meaning, and a double-click inside a title already being edited SHALL select a word and open nothing.

Shift or Ctrl/⌘ clicks and Select mode SHALL keep ticking rows, a press that moves into a drag or a swipe SHALL not select or edit on release, and a row's controls keep their actions. Enter or Space on the row's open control, assistive-technology activation of it, and a click without a matching pointer press SHALL open the task as Enter does. A finger tap, including on a hybrid device with a fine pointer connected, and a click below 768 px SHALL open the task as before. The destination is the page, the side panel or the Inbox's split where they show. The keyboard SHALL be unchanged: Enter opens the task, `F2` edits the title, → shows the details and `a` adds a subtask. This rule SHALL be what a click does under the account's "Select, then edit the title", the server's default until the owner changes it; under "Open details" a click SHALL open the task as Enter does ("Click a task to: the account's choice and the server's default"). Selection works offline and performs no data write.

#### Scenario: First click selects in Today
- **WHEN** Today is shown with the task page preference on a 1280 px screen with a mouse, and the user clicks the title of "Pay rent", which is not selected
- **THEN** "Pay rent" is the selected row with focus on its open control, no title field opens and no page opens

#### Scenario: Second click edits
- **WHEN** "Pay rent" is selected and, a moment later, the user clicks inside its title
- **THEN** the title becomes a text field with the caret where the user clicked

#### Scenario: Same rule beside the side panel
- **WHEN** a user with the side panel open clicks the title of "Call the bank" in a project, then clicks it again a moment later
- **THEN** the first click selects the row and shows "Call the bank" in the panel, and the second turns its title in the list into a text field

#### Scenario: Same rule in the Inbox split
- **WHEN** the Inbox shows its split on a 1440 px screen with the task page preference and the user clicks the title of "Book the dentist" twice, a moment apart
- **THEN** the first click shows it in the pane beside the list, and the second edits its title in place

#### Scenario: Selected with the keyboard
- **WHEN** the user selects "Pay rent" with `j` and then clicks its title
- **THEN** the title becomes a text field at once

#### Scenario: Double-click opens the page
- **WHEN** the user double-clicks the title of "Pay rent", which is not selected, in a project
- **THEN** the task's page opens at `/task/<id>`, and no title field was shown

#### Scenario: Double-click on the selected row
- **WHEN** "Pay rent" is selected and the user double-clicks its title
- **THEN** the task's page opens, and the title is unchanged

#### Scenario: Selecting a word while editing
- **WHEN** a title is already being edited in place and the user double-clicks a word in its field
- **THEN** the word is selected and no page opens

#### Scenario: Empty area
- **WHEN** the user clicks a row in the space between its title and its project name, then clicks the same place again
- **THEN** the first click selects the row, the second keeps it selected and shows it beside the list where a side panel or the Inbox's split shows tasks (`row-edit-action`), and no title field or page opens

#### Scenario: A drag from the selected row
- **WHEN** "Pay rent" is selected in a manually ordered project and the user presses its title, drags it two rows down and releases
- **THEN** the task moves, and no title field opens

#### Scenario: Ticking is unchanged
- **WHEN** "Pay rent" is selected and the user Ctrl+clicks its title
- **THEN** the row is ticked, and no title field opens

#### Scenario: Board card
- **WHEN** the user clicks a card on a project's board with the task page preference, then clicks it again
- **THEN** the card is selected and no page opens; Enter or a double-click opens its page

#### Scenario: Filter view
- **WHEN** the user clicks a result in the Filter view with the task page preference
- **THEN** the result is selected and no page opens

#### Scenario: Screen reader activation
- **WHEN** a screen reader user moves to the row of "Pay rent" and activates its open control
- **THEN** the task opens as with Enter, and no title field opens

#### Scenario: Tap on a phone
- **WHEN** the user taps the title of "Pay rent" on a 390 px wide touch screen
- **THEN** the task's page opens as before

#### Scenario: Enter still opens
- **WHEN** a row is selected with a click and the user presses Enter
- **THEN** the task opens: its page, or the side panel or the Inbox's split where they show

#### Scenario: Open details as the account's choice
- **WHEN** the account's "Click a task to" is "Open details" and the user clicks the title of "Pay rent", which is not selected, with the task page preference
- **THEN** the task's page opens as with Enter, and no title field opens

#### Scenario: An old device preference is ignored
- **WHEN** a device had stored the old device preference "Click a task to" as "Expand the row" and the account follows the server's default, "Select, then edit the title"
- **THEN** a click selects the row and a second click edits its title, and no details expand under it

#### Scenario: Double-click kept in the side panel
- **WHEN** Open tasks is In a side panel, "Double-click opens the page" is off, and the user double-clicks "Call the plumber" and then presses Enter
- **THEN** the side panel shows "Call the plumber" and no task page opens

#### Scenario: Double-click opens the dialog when tasks open in one
- **WHEN** Open tasks is In a dialog on a 1280 px screen and the user double-clicks the title of "Pay rent" in a project
- **THEN** "Pay rent" shows in the dialog over the project, and no page opens

### Requirement: Subtasks in a project's Completed group
In a project's Completed group (list layout, web and phone), a completed subtask whose parent is also in the group SHALL be listed under its parent, indented one level per depth, in the subtasks' order, and SHALL fold with the parent's fold control as in the open list, on this device. The group's top-level rows SHALL follow the group's order ("Completed group in a project"): under manual order the most recently completed first, each by its own completion time. A completed subtask whose parent is not in the group (still open, or in another project) SHALL be a top-level row of the group that names its parent. The group's heading count SHALL count every completed task in it, nested or not. Nothing is written: the nesting is drawn from the tasks' parents, so it follows sync like the open list.

#### Scenario: A finished task with its steps
- **WHEN** "Buy tape" was completed, then its parent "Pack boxes", and the user opens the project's Completed group
- **THEN** "Pack boxes" is a row with "Buy tape" indented under it, and the heading reads "Completed 2"

#### Scenario: A subtask of an open task
- **WHEN** "Call back" is completed while its parent "Book van" is still open
- **THEN** "Call back" is a top-level row of the Completed group that names "Book van"

### Requirement: A repeating task's completed occurrences in a project's list
In a project's list that shows completed tasks, kept in place or in its Completed group, and in a board's Completed column, a repeating task SHALL show its open occurrence and, of its completed occurrence records, only the one completed most recently; older completed occurrences SHALL be left out of the list and of its "n completed" counts. Every other completed task SHALL be shown as before. This SHALL be presentation only: nothing SHALL be written or deleted, and the Completed view, search, the task's history and a habit's streaks SHALL keep every occurrence. It SHALL work offline from the device's own data and, since it writes nothing, converges with the tasks it reads: after a sync brings an occurrence completed on another device, the list SHALL show that one if it is the latest.

#### Scenario: A daily task in place
- **WHEN** "Water the plants" repeats every day, was completed on each of the last five days, and the project shows completed tasks in place
- **THEN** the list shows the open "Water the plants" and one ticked "Water the plants", today's, and the Completed view still lists all five

#### Scenario: In the Completed group
- **WHEN** the same project shows completed tasks in its Completed group and the user ticks today's occurrence
- **THEN** the group's count stays the same, today's occurrence replaces yesterday's in the group, and a one-off task completed earlier is still listed

### Requirement: Completed tasks at the end of every list
Inbox, Upcoming, Anytime, Someday, Assigned to me, a label's page and a place's page SHALL end with a **Completed** group, closed by default, with its count on the heading, as a project's list does, unless Completed tasks reads Hide in the list's Display options. The group SHALL hold the completed tasks the list would hold if they were open: with the same project, label, place, date, assignee, archived-project and filter rules; Upcoming's SHALL hold only tasks dated after today. Skipped occurrences and deleted tasks SHALL be left out, and of a repeating task only the occurrence completed most recently SHALL be listed. A label's page and the Inbox SHALL order the group by their own Order by, most recently completed first under manual order; the other lists SHALL order it most recently completed first. The group SHALL not be shown while it would be empty.

Completing a task SHALL move it into the group; its circle there SHALL reopen the task and return it among the open ones. Whether the group is open SHALL be remembered per list on the device. Completed tasks SHALL never count in a list's count, the sidebar or the icon badge. The group SHALL be worked out on the device from its own tasks, SHALL work offline, and SHALL follow completions, reopenings and edits synced from other devices, so devices holding the same tasks show the same group. It SHALL be the same on the phone and in the native lists. Today SHALL keep Done today (OpenSpec `today-closed-list`), and saved views SHALL keep the choice they have.

#### Scenario: Ticked by mistake
- **WHEN** the user ticks "Buy stamps" in the Inbox, unfolds Completed at the end of the list and clicks its circle
- **THEN** "Buy stamps" is open again among the Inbox's open tasks, without leaving the Inbox

#### Scenario: Upcoming
- **WHEN** a task dated next Friday and a task dated last Friday are both completed
- **THEN** Upcoming's Completed group lists the first and not the second

#### Scenario: Label
- **WHEN** the label "errand" is on two completed tasks, one of them in an archived project
- **THEN** the label's page ends with "Completed 1", holding the other one

#### Scenario: Repeating task
- **WHEN** "Water the plants" with the label "home" was completed on each of the last five days
- **THEN** the label's Completed group lists it once, by the latest occurrence

#### Scenario: Completed on another device
- **WHEN** the phone completes a task of Anytime offline and then syncs
- **THEN** the laptop's Anytime moves the task into its Completed group without a reload, and both devices show the same count

#### Scenario: Counts
- **WHEN** the Inbox holds two open tasks and five completed ones
- **THEN** its count reads 2 and its Completed heading reads 5

### Requirement: A cut value ends in an ellipsis
A row's property cell (its project, labels, date or estimate) whose value is wider than its slot SHALL end in an ellipsis, never be cut mid-word at the slot's edge, and the whole value SHALL stay in its accessible name or its tooltip.

#### Scenario: A long project name in Today
- **WHEN** Today lists a task of "Home renovation with a rather long project name" at 1280 px
- **THEN** the project cell reads "Home renovation wit…" inside its slot, and resting the pointer on it or focusing it shows the whole name

### Requirement: Completed tasks kept in place
While a project's list layout shows completed tasks (Completed tasks: Show, not a reusable list, not the timeline), its Display options SHALL offer **Keep completed tasks in place** under Completed tasks, off by default, one personal synced choice per project (OpenSpec change `completed-everywhere`). When on, each completed task of the project SHALL be shown where an open task with the same parent, section and position would be, as a completed row (ticked, title struck through), with its subtasks under it; the list SHALL have no Completed group and no section SHALL offer its "n completed". The view's query and duration filters SHALL apply to completed tasks as to open ones. A sub-project open in place in that list SHALL show its own completed tasks in place too. Unticking a task SHALL reopen it where it is. The board, the timeline and reusable lists SHALL be unchanged. Only the choice is written: the list is the same offline, and follows the tasks as they sync and converge.

#### Scenario: A finished task and its steps
- **WHEN** both are chosen and the project holds the completed "Abrechnung 2025" with its completed subtasks "12/2025", "11/2025", "10/2025" and "09/2025" in that order, completed in another order, and the open "02/2026"
- **THEN** the list shows "Abrechnung 2025" struck through with its four subtasks under it in their order, then "02/2026", and no Completed group

#### Scenario: Off by default
- **WHEN** Completed tasks reads Show and nothing else was chosen
- **THEN** the completed tasks are in the Completed group at the end, newest first, as before

#### Scenario: A section
- **WHEN** both are chosen and the section "Garden" holds the open "Mow" and the completed "Weed"
- **THEN** "Weed" is shown in "Garden" after "Mow", and "Garden" shows no "n completed"

#### Scenario: A sub-project opened in place
- **WHEN** both are chosen in "Home" and the user opens its sub-project "Garden", which holds the open "Mow" and the completed "Weed"
- **THEN** Garden's block shows "Mow" then "Weed"

#### Scenario: Completed tasks hidden
- **WHEN** Keep completed tasks in place is on and the user chooses Completed tasks: Hide
- **THEN** the list shows open tasks only, and Display options no longer offers Keep completed tasks in place

### Requirement: A row's menu nests and un-nests the task
In a tree list the person may reorder (the Inbox, a project in its List layout), the row's menu SHALL offer "Make subtask of “…”", naming the task above it at the same level that Tab would make its parent, and "Move out of “…”", naming its parent, which Shift+Tab would leave, each only where that key would act. Each SHALL write what the key writes, as one step with Undo. The native row's More actions… opens this menu, so the apps reach them without a sideways drag.

#### Scenario: Make a subtask from the menu
- **WHEN** a project lists "Plan the trip" above "Book the hotel" at the top level and the person opens the menu of "Book the hotel" and chooses Make subtask of “Plan the trip”
- **THEN** "Book the hotel" shows under "Plan the trip", and Undo puts it back

#### Scenario: Nothing to nest under
- **WHEN** the person opens the menu of a project's first top-level task
- **THEN** the menu offers neither item

### Requirement: Distinguish edit and schedule during a swipe
On rows that support touch title editing, the revealed short and full swipes toward the start of the line SHALL identify their actions with distinct icons, localized labels and theme tints. The short swipe SHALL show a pencil, **Edit** and the informational tint. The full swipe SHALL show a calendar, **Schedule** and the accent tint.

#### Scenario: Short swipe edits the title
- **WHEN** a user releases a short swipe on an editable phone list row
- **THEN** the list opens and focuses the inline title editor without another tap
- **AND** the revealed edge identifies the action with a pencil, **Edit** and the informational tint

#### Scenario: Full swipe opens scheduling
- **WHEN** the user continues the swipe past the scheduling threshold and releases
- **THEN** the edge switches to a calendar, **Schedule** and the accent tint and the date sheet opens on release

#### Scenario: Save a title offline
- **WHEN** the user saves a title while offline
- **THEN** the edit is recorded by the existing task title operation and follows its normal sync and convergence rules

### Requirement: Audio feedback for a completed task

While **Task completion sound** is on, a successful user-initiated completion in the foreground SHALL request one short, locally generated cue. A completed occurrence, a parent with descendants or a bulk completion SHALL produce at most one cue for the action. Playback SHALL work offline when allowed by the playback host and SHALL leave task data and its convergence unaffected. Reopen, Undo, rejected or no-op actions, automation and changes received through sync SHALL produce no cue. Playback SHALL never delay or fail the task operation. There SHALL be no queued cue when a client is hidden or audio is unavailable.

#### Scenario: Complete a recurring occurrence or a parent
- **WHEN** the opted-in user checks a recurring occurrence or completes a parent with open subtasks in the foreground
- **THEN** the action produces one cue regardless of how many task records change

#### Scenario: Finish several selected tasks
- **WHEN** the opted-in user completes a selection containing open tasks
- **THEN** the successful bulk action produces one cue

#### Scenario: Completion from another client
- **WHEN** a task completion arrives through sync or an automation
- **THEN** rows and counts update according to the existing rules and no cue plays

#### Scenario: Sound unavailable
- **WHEN** the audio host blocks playback during a task completion
- **THEN** completion and Undo work as usual and the sound is skipped
