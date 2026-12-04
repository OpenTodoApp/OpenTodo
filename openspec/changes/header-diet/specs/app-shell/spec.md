## ADDED Requirements

### Requirement: Two actions in a page header
A page header SHALL hold its title, at most two visible actions, its overflow menu and Help (interface guide rule 2); a page's other actions SHALL be items of its menus. Nothing a page header leaves out SHALL become a row between the header and the content (rule 4). The interface budget SHALL check it: on every layout of a project (list, board, timeline) at most the header and the quick add above the content, rows a layout draws above its own grid included, and at most two shown actions in the header besides its menus and Help. Titles SHALL carry no decorative icon before them; a project's, label's or view's own mark stays. This is presentation only: it reads and writes no data and works offline.

#### Scenario: A project's header
- **WHEN** the owner opens a shared project with a public link on a 1280 px screen
- **THEN** the header shows the project's name in full, its lead line ("40%" with a ring, "2 members"), "Public" (its Share button, a ghost button with a globe), one display button naming the layout ("List ▾"), the project menu and Help

#### Scenario: Layouts from the display options
- **WHEN** the user activates a project's display button, which names its layout ("Board ▾"), in any layout
- **THEN** it opens with List, Board, Timeline and Calendar to choose from, the timeline's Days and Weeks follow while the timeline shows, the list's Columns switch where custom fields are offered, and in the Calendar layout the calendar's own options; there is no second display button, and `v` still cycles the layouts

#### Scenario: A project's Calendar layout on a phone
- **WHEN** a project in the Calendar layout is opened at 390 px
- **THEN** the bar holds the display button and the project menu as in the other layouts, the line under the title reads its progress, members and Public, and only the calendar's range row sits above the grid

#### Scenario: Filter from the project menu
- **WHEN** the user chooses Filter… in the project menu on a 1280 px screen and picks Quick wins
- **THEN** the list narrows, and the active filter shows as a chip in the header that clears it

#### Scenario: A board and a timeline
- **WHEN** a project is shown as a board or a timeline
- **THEN** the content starts right under the quick add

#### Scenario: Calendar's completed tasks
- **WHEN** the Day, Week, Month or Plan is open at 1280 px
- **THEN** the header holds Previous, Today, Next, the range switch, the Re-plan prompt when there is one, the menu and Help, and "Show completed tasks" is a checked or unchecked item of that menu

#### Scenario: Weekly review, Close the day, Statistics
- **WHEN** one of them is opened
- **THEN** its title has no icon before it

### Requirement: Index pages on a phone
Below 768 px, Projects, Labels, Views, a dashboard and a saved view SHALL put nothing between their large title and their content but what the content needs: no bare count under the title, no row of buttons, no tab that has nothing in it. A page that creates things SHALL offer one add in the shell's bar (New project, New label, New view), its other create actions as items of its menu (From a template…, New board). Projects SHALL show Active and Archived tabs only while a project is archived, and its table SHALL give a project's name the row's width: no visible header row and the health under the name. A saved view's Pin and Unpin SHALL be items of its menu only. A dashboard SHALL show no panel count, its Add panel choice only while a panel can be added, and Arrange as an item of its menu. Labels SHALL draw no drag grip on a touch screen; Move up and Move down in a label's menu reorder it there. This is presentation only: it reads and writes no data and works offline.

#### Scenario: Projects at 390 px
- **WHEN** a person with seven projects and none archived opens Projects on a phone
- **THEN** the title is followed by the find field and the projects, with no "7", no button row, no tabs and no table header, and the bar holds one New project button

#### Scenario: Labels at 390 px
- **WHEN** a person opens Labels on a phone
- **THEN** the labels follow the title directly, and New label is the bar's one add

#### Scenario: A saved view at 390 px
- **WHEN** a person opens a pinned saved view on a phone
- **THEN** no Unpin button has a row of its own; Unpin is in the view's menu

### Requirement: Updates filter in the header
Updates SHALL offer its Project, Person and Kind filters as one Filter menu in the page header (a sheet on a phone), its button marked while a filter is on, never as selects on a row of their own. In the feed, a run of consecutive rows of one project SHALL show the project's name once, on the run's first row. A day SHALL be a group bar in sentence case, and a row's task link SHALL stay inline with its sentence. This is presentation only: the filters keep their behaviour, read the same local and server pages, and work offline as before.

#### Scenario: Filter by person
- **WHEN** a person opens Filter on Updates and chooses Bob under Person
- **THEN** only Bob's changes show and the Filter button is marked

#### Scenario: One project, many rows
- **WHEN** ten changes in a row belong to "Home renovation"
- **THEN** its name shows under the first of them only
