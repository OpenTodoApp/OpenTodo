## ADDED Requirements

### Requirement: Notes home

With no words and no chips in the search field, the top of the Notes list SHALL be the notes home, above a heading **All notes** with the number of notes: **Today** (only while daily notes are on) with the date, the first words of today's daily note and a field **Add to today…** that adds its words as a new line at the end of today's daily note, creating the note when the day has none; **From your notes**, the five newest open tasks made from standalone notes, each with the title of its note, opening the task; and **Pinned**, the pinned notes in the favourites order as cards showing the note's project, when it last changed, its title, its first words, the progress of its checklist ("2 of 5") when it has one, and a chip for each kind of block it holds among Formula, Diagram, Table, Callout and Note. A group with nothing to show SHALL NOT be drawn. Pinned notes SHALL NOT be listed a second time as a group of the list. The home reads local data only, and Add to today works offline as a local write that syncs later.

#### Scenario: A line for today
- **WHEN** daily notes are on and the user types "Call the fitters" in Add to today and presses Enter
- **THEN** "Call the fitters" is the last line of today's daily note and the field is empty

#### Scenario: What a pinned note holds
- **WHEN** the pinned note "Packing for Lisbon" has five checklist items, two of them ticked
- **THEN** its card shows "2 of 5" with a bar two fifths full

#### Scenario: Searching hides the home
- **WHEN** the user types "budget" in the search field
- **THEN** the home is not shown and the list shows the matches

### Requirement: Note page

A standalone note opened from the Notes page SHALL open as its own page at every width, with Back to Notes, its text in a reading column at most 42 rem wide, and, on a screen of at least 1100 px while the details are shown, a margin beside the text with **On this page** (the note's headings; choosing one scrolls to it), **Connections** (Links and Linked from), **Version history** (opening the versions dialog; nothing is asked of the server before) and **Info**. The margin SHALL be shown by default; the note's menu SHALL hide and show it, and the device SHALL remember the choice. Below 1100 px the same details SHALL open as a sheet from the note's menu. The note SHALL draw its own outline only on a wide screen with the margin hidden; elsewhere the margin or the Details sheet lists the headings.

#### Scenario: The margin
- **WHEN** the user opens "Kitchen planning call", which has the headings Agenda and Budget, on a 1280 px screen
- **THEN** the note fills the page and the margin lists Agenda and Budget under On this page

### Requirement: One toolbar on a note page

An editable note on its page SHALL show one toolbar above its text, always: Bold, Italic, Link, Bullet list, Checklist and More formatting, then **Insert** at the end, which SHALL open every block available at the caret as a grid of named tiles (a sheet on a phone). Below 640 px Insert SHALL show only its icon, named for assistive technology, and Bullet list SHALL move into More formatting so the row fits without scrolling sideways. The toolbar SHALL NOT show in a read-only note or in Markdown mode. Typing "/" SHALL still work.

#### Scenario: A formula from Insert
- **WHEN** the user chooses Insert and then Formula
- **THEN** a formula block is inserted at the caret, as the "/" command Formula does

### Requirement: Previews leave out formulas and diagrams

The words a note shows in a list row, a pinned card or the Today card SHALL leave out the source of its formulas (math code blocks and display math) and diagrams (Mermaid code blocks); search SHALL still find their words.

#### Scenario: A budget formula
- **WHEN** a note holds the formula block `\text{total} = 4 \times 1250`
- **THEN** its row's words do not show `\text{total}`

### Requirement: Stream entries as cards

Each Stream entry SHALL be drawn as a card with space between entries and before each day's heading. A drawn formula, diagram or code block in an entry SHALL be cut with the entry, never scrolled inside it.

#### Scenario: A long formula
- **WHEN** a Stream entry holds a formula wider than the entry
- **THEN** no scroll bar shows inside the entry


### Requirement: Notes open in the mode kept, else the List
The Notes page header SHALL offer a List | Stream | Graph switch (on a phone, one control in the page bar that opens a menu of the three), the Notes space of the sidebar SHALL list Graph under All notes, and the key `v` on the page SHALL move to the next mode in that order. Graph mode SHALL be at `/notes?view=graph` and Stream mode at `/notes?view=stream`, and a standalone note opened from either at `/notes/<id>?view=graph` or `/notes/<id>?view=stream`, so the address can be shared, and Back and reload keep the mode. The last mode shown SHALL be kept on the device, never synced, and every way into Notes that names no mode (`g e`, the palette, the Tasks | Notes switch) SHALL open it, while the sidebar's All notes and Graph name theirs. With no mode kept, every width SHALL open the List, whose top is the notes home; storage being unavailable SHALL open the same. Every mode SHALL share the page's title, count and search field with its chips. Offline it works the same, since nothing is sent; there is nothing to converge.

#### Scenario: Switch to the graph
- **WHEN** the user on the Notes list chooses Graph
- **THEN** the address becomes `/notes?view=graph`, the graph replaces the list under the same header, and Back returns to the list

#### Scenario: Remembered
- **WHEN** the user leaves Notes in Graph mode and later opens Notes from the sidebar on the same device
- **THEN** Notes opens in Graph mode

#### Scenario: Reload
- **WHEN** the user reloads `/notes?view=graph`
- **THEN** the graph is shown

#### Scenario: A phone starts in the List
- **WHEN** the user opens Notes for the first time on a phone
- **THEN** the List with the notes home is shown, and choosing Stream from the page bar's menu keeps the Stream for later visits on that phone

#### Scenario: The key cycles
- **WHEN** the user on the Notes list presses `v` twice
- **THEN** the Stream is shown after the first press and the graph after the second

## MODIFIED Requirements

### Requirement: Writing from the search field
While the search field holds words, the list SHALL show as its first row **New note "<words>"**. The list cursor SHALL start on the first matching note when there is one and on the New note row otherwise; Up from the first result SHALL reach the New note row, and Enter SHALL open what the cursor is on. Choosing the New note row SHALL create a standalone note titled with the trimmed words, in the project of the first `in:` chip when there is one the user may write in and otherwise without a project, with the labels of the label chips, clear the words (the chips stay), and open the note with the caret in its body: as its page, where on a phone the row is at least 48 px tall. Creating SHALL work offline as a local write that syncs later, and Undo SHALL remove the note.

#### Scenario: Write right away
- **WHEN** the user presses `/` on the Notes page, types `Packing for Lisbon`, which matches no note, and presses Enter
- **THEN** a note "Packing for Lisbon" is created and open with the caret in its body, and the search field is empty

#### Scenario: Search still comes first
- **WHEN** the note "Trip" contains "ferry" and the user types `ferry` and presses Enter
- **THEN** "Trip" opens and no note is created

#### Scenario: Create although notes match
- **WHEN** the user types `ferry`, presses Up and then Enter
- **THEN** a note "ferry" is created

#### Scenario: Into the chips' project and labels
- **WHEN** the field holds the chips "in: Renovation" and "@ quotes" and the user types `Tiles` and presses Enter
- **THEN** a note "Tiles" is created in Renovation with the label "quotes", and the two chips stay in the field

#### Scenario: Offline
- **WHEN** the device is offline and the user creates a note from the search field
- **THEN** the note is shown at once, survives a reload, and syncs when the network returns

### Requirement: The Stream
The Stream SHALL show the standalone notes the page lists (the search field's chips apply) as entries grouped under a bar for the day each note was written, Today, Yesterday and then the date, with the day's number of notes, newest day and newest note first. Each entry SHALL show the note's title in semibold when it has one, then its text rendered as in a read-only note, cut after 8 lines with **Show more** (and **Show less** once expanded), then one line with the time it was written, its project, its labels as chips, a pin mark when pinned, and, revealed on hover or focus and always shown on touch, Pin and the note's menu. Activating an entry SHALL open the note as a row of the List does, as its own page, and `j`/`k`, the arrows, Enter and `p` SHALL work on entries as on rows. While the search field holds words, the matches SHALL be shown in their ranking without day bars. The Stream SHALL show 50 entries, then Show more with the number shown and the total. It reads local data only, so it works offline and follows notes written on other devices after sync.

#### Scenario: Today and yesterday
- **WHEN** the user wrote two notes today and one yesterday and opens the Stream
- **THEN** a Today bar with 2 is followed by today's notes, newest first, then a Yesterday bar with 1 and yesterday's note

#### Scenario: A long note
- **WHEN** a note's text runs to 30 lines
- **THEN** its entry shows 8 lines and Show more, which shows the whole text in place

#### Scenario: Searching
- **WHEN** the user types `ferry` in the search field in the Stream
- **THEN** the notes that match are shown as entries in their ranking, without day bars

### Requirement: Open notes as tabs

From 768 px the note page SHALL show the notes left open on this device as tabs above the note once two or more are open, at most five, the open note always among them, each named by its current title. Choosing a tab SHALL open its note; closing the open note's tab SHALL open the next tab, or return to the list when none is left.

#### Scenario: Back to an earlier note
- **WHEN** the user opens "Budget 2027", then "Books for the winter", then chooses the tab "Budget 2027"
- **THEN** "Budget 2027" opens and both tabs stay

### Requirement: Note details

A standalone note open beside a task screen SHALL offer Details: on a computer a panel beside the note, on a phone a sheet (on the note page they are its margin, "Note page"). Details SHALL have the tabs Outline (the note's headings; choosing one scrolls to it), Links (the items the note links to and the items that link to it), Versions (the versions of the note's text; choosing one opens it in the versions dialog) and Info (words, tasks made from the note, when it was created and last changed). The device SHALL remember whether the panel is shown.

#### Scenario: Who links here
- **WHEN** the note "Thursday 18 December" links to "Kitchen planning call" and the user opens Links in the details of "Kitchen planning call"
- **THEN** "Thursday 18 December" is listed


## REMOVED Requirements

### Requirement: The docked note's width
**Reason**: Notes open as pages at every width (notes-atlas D1); there is no docked note beside the Notes list to resize.
**Migration**: None; the stored width is no longer read.

### Requirement: Insert bar
**Reason**: Replaced by "One toolbar on a note page" (notes-atlas D4): one row with formatting and Insert.
**Migration**: The blocks are under Insert; "/" works as before.

### Requirement: Journal month in the Notes space
**Reason**: The sidebar's Notes space lists Journal under Today's note, and Projects with notes (notes-atlas D3); the month stays on the Journal page and in a daily note's calendar.
**Migration**: Open Journal from the sidebar.

### Requirement: List, Stream or Graph
**Reason**: Replaced by "Notes open in the mode kept, else the List" (notes-atlas D2): with no mode kept, a phone opens the List and its home, not the Stream.
**Migration**: A phone that chose the Stream keeps it; choosing Stream from the page bar's menu keeps it for later visits.
