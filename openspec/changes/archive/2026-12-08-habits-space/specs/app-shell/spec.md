## MODIFIED Requirements

### Requirement: Sidebar spaces
The sidebar SHALL have up to three spaces, Tasks, Notes and Habits, in that order, each shown only while its feature is on (Tasks always), chosen with the space switch under the workspace control, which is not a destination and does not count against the six primary destinations; with fewer than two spaces on, the switch SHALL NOT be shown. In the Tasks space the sidebar SHALL be as "Sidebar structure" describes. In the Notes space the primary destinations and the groups SHALL be replaced by **All notes** (opening `/notes`), a **Pinned** group listing the user's pinned standalone notes of the current workspace in the favourites order, and a **Recent** group listing the five most recently changed standalone notes that are not pinned; each note row SHALL show the note icon and the title ("Untitled note" when empty) and open the note. In the Habits space they SHALL be replaced by **Habits** (opening `/habits`), one group per part of the day that has an open habit (Morning, Afternoon, This Evening, then Any time), and a folded **Graduated** group when a habit has graduated; each habit row SHALL show the habit's colour, its title on one line and a mark for today's check-in (done, or due today, or nothing when today has no occurrence), and SHALL open the habit's page. The workspace control, search, the schedule and the footer SHALL be the same in every space. Choosing a space SHALL open its home (Tasks: the device's start view; Notes: `/notes`; Habits: `/habits`); choosing the space already shown SHALL do nothing. The space SHALL be kept on the device only, never synced; when storage is unavailable it SHALL hold for the visit, and a stored space that is off SHALL read as Tasks. Opening the Notes page or a note, by any means, SHALL show the Notes space; opening the Habits screen or a habit's page SHALL show the Habits space; opening a task, a project, a label, a view or any other task screen SHALL show the Tasks space; Settings, Help, Import, the theme editor, the Assistant page and the Trash SHALL keep the space as it was. In the icon rail the switch SHALL be one icon per space, stacked and named in their tooltips; in the phone drawer it SHALL be at the top, under the workspace control; the phone tab bar SHALL be the same in every space. Every space reads local data only, so it works offline, and its rows follow pins, renames, new notes, new habits and check-ins from other devices after sync.

#### Scenario: Switch to Notes
- **WHEN** the user in Today selects Notes in the sidebar's switch
- **THEN** the Notes page opens, the sidebar shows All notes, Pinned and Recent instead of the task destinations and projects, and the workspace control and footer stay where they were

#### Scenario: Back to Tasks
- **WHEN** the user whose start view is Today selects Tasks while a note is open
- **THEN** Today opens and the sidebar shows the task destinations and groups as before

#### Scenario: Switch to Habits
- **WHEN** the user has "Run" (Morning, done today), "Read" (This Evening, due today) and a graduated "Floss", and selects Habits in the switch
- **THEN** the Habits screen opens, and the sidebar shows Habits, a Morning group with Run marked done, a This Evening group with Read marked due, and a folded Graduated group with Floss

#### Scenario: A habit from the sidebar
- **WHEN** the user in the Habits space selects Read in the sidebar
- **THEN** Read's habit page opens and the Habits space stays shown

#### Scenario: A link to a task
- **WHEN** the user in the Notes space follows a link in a note to a task
- **THEN** the task opens and the sidebar shows the Tasks space; Back returns to the note and the Notes space

#### Scenario: A note from the palette
- **WHEN** the user in the Tasks space opens a note from the search and command palette
- **THEN** the note opens and the sidebar shows the Notes space

#### Scenario: A habit in a task list
- **WHEN** the user in the Tasks space checks in a habit from Today's habits strip
- **THEN** the sidebar still shows the Tasks space

#### Scenario: Settings keeps the space
- **WHEN** the user in the Habits space opens Settings
- **THEN** the sidebar still shows the Habits space

#### Scenario: Remembered on the device
- **WHEN** the user leaves the app in the Notes space on a laptop and reloads it at `/settings`
- **THEN** the sidebar shows the Notes space on the laptop, and the user's phone keeps its own space

#### Scenario: A stored space that is off
- **WHEN** the device stored the Habits space and the user then turned Habits off
- **THEN** the sidebar shows the Tasks space and the switch has no Habits option

#### Scenario: Pinned and recent
- **WHEN** the user has pinned "Wi-Fi" and "Packing list" and edited "Trip" a minute ago
- **THEN** the Notes space lists "Wi-Fi" and "Packing list" under Pinned in the pinned order and "Trip" first under Recent, and a pin made on another device appears after sync

#### Scenario: A check-in on another device
- **WHEN** the user checks in Read on the phone while the laptop shows the Habits space
- **THEN** Read's row on the laptop shows the done mark after sync

#### Scenario: Phone drawer
- **WHEN** the user on a 390 px phone opens the drawer
- **THEN** the switch is at the top of the drawer under the workspace control, and the tab bar below the page reads Inbox, Today, Upcoming and Search in every space

#### Scenario: Offline
- **WHEN** the device is offline and the user switches to Notes, then to Habits
- **THEN** each space and its home show from local data with no request

### Requirement: The sidebar keeps its width between spaces
The sidebar's rows and the space switch SHALL keep their size and place when the user switches between spaces, whether or not one space's content needs a scrollbar: where scrollbars take room, the expanded sidebar SHALL keep that room in every space, and the icon rail SHALL draw no scrollbar and keep scrolling. The switch SHALL fill the row in every space and language: each unselected option SHALL be its icon alone at the control's square size, and the selected option SHALL take the rest of the row with its icon and name; a name longer than its room SHALL end with an ellipsis, with its full name still announced. Every option SHALL be named in its tooltip and accessible name. With reduced motion the change of widths SHALL be immediate.

#### Scenario: Switch spaces with scrollbars shown
- **WHEN** a user on Windows with twenty projects switches from Tasks to Notes and back on a 1280 px screen
- **THEN** the switch keeps its width and position, and the rows above the groups do not move

#### Scenario: A long translation
- **WHEN** the interface is in German and Tasks, Notes and Habits are on
- **THEN** the switch shows "Aufgaben" with its icon and two icons, then after choosing Habits it shows two icons and "Gewohnheiten" with its icon, in the same row width

#### Scenario: Names of the icons
- **WHEN** a pointer rests on the Notes icon, and a screen reader user moves to it
- **THEN** the tooltip reads "Notes", and the option is announced as "Notes", one of three, not selected

#### Scenario: Two spaces
- **WHEN** only Tasks and Notes are on
- **THEN** the switch shows the selected space's icon and name and the other space's icon, and fills the row

### Requirement: Destinations of features that are off
The sidebar (its primary destinations, the More group or menu, the phone drawer and the space switch) and Settings → Appearance → Sidebar SHALL leave out every destination of a feature the current workspace has off (`workspaces` "Workspace features"): Notes, Calendar, Habits, Focus, Routines, Review and Statistics, and Locations. The space switch SHALL leave out the Notes space while Notes is off and the Habits space while Habits is off for the user. A promoted destination of such a feature SHALL be left out without changing the stored promotion, and SHALL come back in its place when the feature is turned on or another workspace is current. This works offline from the cached workspace.

#### Scenario: Calendar off
- **WHEN** the current workspace has Calendar off
- **THEN** the sidebar's primary destinations are Inbox, Today and Upcoming, and `sidebar_order` is unchanged

#### Scenario: Promoted Focus
- **WHEN** a user promoted Focus and switches to a workspace with Focus off
- **THEN** Focus is not in the sidebar nor in Appearance → Sidebar, and switching back shows it promoted again

#### Scenario: Notes off
- **WHEN** the current workspace has Notes off and Habits is on
- **THEN** the space switch shows Tasks and Habits, and no Notes option

#### Scenario: Notes and Habits off
- **WHEN** the current workspace has Notes off and the user has Habits off
- **THEN** the sidebar shows no space switch, and the Tasks space is shown
