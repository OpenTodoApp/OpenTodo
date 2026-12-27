## ADDED Requirements

### Requirement: The Sheets
In Sheets mode the Notes page SHALL show its notes as a wall of sheets on the canvas, in as many columns as the page has room for (two on a phone), each sheet in the shortest column so that the wall keeps the order of the list. A sheet SHALL show the note's first picture across its top when it has one, its title, the start of its text drawn as the note draws it (headings, checklists, tables, formulas, diagrams, quotes and callouts), cut with a fade when it is longer, and at its foot the project, "Template", "Shelved", "Completed" or "Archived" when true, the number of files, a pin when it is pinned and when the text last changed. An embedded note SHALL show as its link. What a sheet draws SHALL not take focus or react to the pointer: the whole sheet is one control, named by the note's title, that opens the note; its menu is the row menu of the List. An untitled note SHALL go by its first line, which its text then leaves out.

Without words and chips the first sheets SHALL be **Today**, only while daily notes are on, with the date, the last lines of today's daily note and the field **Add to today…**, which adds its words as a new line at the end of that note and creates it when the day has none (the daily note itself is then not repeated on the wall); **From your notes**, the five newest open tasks made from standalone notes, each opening its task; then the pinned notes in the favourites order, then every other note in the chosen order, 50 at a time with Show more. A sheet with nothing to show SHALL NOT be drawn. With words in the search field each sheet SHALL show the passage that matches in place of its start, the best match first, pinned or not.

The arrow keys SHALL move to the sheet they point at, `j` and `k` in the order of the notes, Enter opens. The wall reads the device's copy only: it works offline, sends nothing and has nothing to converge; Add to today is a local write that syncs later.

#### Scenario: Read without opening
- **WHEN** the note "Packing for Lisbon" holds a photo and a checklist of five items, two ticked, and the user opens Notes
- **THEN** its sheet shows the photo, the title and the checklist with two items ticked, and choosing it opens the note

#### Scenario: A line for today
- **WHEN** daily notes are on and the user types "Call the fitters" in Add to today and presses Enter
- **THEN** "Call the fitters" is the last line of today's daily note, the field is empty, and the daily note has no second sheet on the wall

#### Scenario: Pinned first
- **WHEN** the user has pinned "Wi-Fi" then "Packing list" and opens Notes
- **THEN** their sheets come before every other note's, in that order, each with a pin at its foot

#### Scenario: Searching
- **WHEN** the user types "ferry" in the search field
- **THEN** Today and From your notes are not shown, and each sheet left shows its title and the passage around "ferry", highlighted

#### Scenario: Arrows go where they point
- **WHEN** focus is on the first sheet of a wall of three columns and the user presses →
- **THEN** focus moves to the sheet beside it, and `j` moves to the next note in the order

#### Scenario: Offline
- **WHEN** the device is offline and the user opens Notes
- **THEN** the sheets are shown from local data with no request but for pictures not yet on the device, whose sheets show without one

### Requirement: Projects over the Sheets
In Sheets mode the header SHALL show **All** and the projects that hold notes, at most eight, the fullest first, in one row that scrolls sideways. Choosing a project SHALL narrow the wall to its notes as an `in:` chip does, so words, sorting and a new note follow it, and it SHALL not show a second time as a chip in the search field; choosing it again, or All, SHALL show every note. On a phone the row takes the search field's place until search is opened. Without a project that holds notes the row SHALL NOT be drawn. The choice SHALL be kept on the device with the other chips, never synced, and SHALL work offline.

#### Scenario: One project's notes
- **WHEN** the user chooses "Renovation" over the wall and then New note
- **THEN** the wall shows only notes in Renovation, and the new note is in Renovation

#### Scenario: Back to all
- **WHEN** "Renovation" is chosen and the user chooses All
- **THEN** every note is on the wall and no project is chosen

### Requirement: Notes open in the mode kept, else the Sheets
The Notes page header SHALL offer a Sheets | List | Stream | Graph switch (on a phone, one control in the page bar that opens a menu of the four), the Notes space of the sidebar SHALL list Graph under All notes, and the key `v` on the page SHALL move to the next mode in that order. Sheets mode SHALL be at `/notes`, List mode at `/notes?view=list`, Graph mode at `/notes?view=graph` and Stream mode at `/notes?view=stream`, and a standalone note opened from one of them at `/notes/<id>` with the same `view`, so the address can be shared, and Back and reload keep the mode. The last mode shown SHALL be kept on the device, never synced, and every way into Notes that names no mode (`g e`, the palette, the Tasks | Notes switch) SHALL open it, while the sidebar's Graph names its own and its All notes leaves the Graph for the Sheets, or for the List where the List was the last of the two chosen. With no mode kept, every width SHALL open the Sheets, also on a device where an earlier version kept the List, since it kept it without being asked; storage being unavailable SHALL open the same. Every mode SHALL share the page's title, count and search field with its chips. Offline it works the same, since nothing is sent; there is nothing to converge.

#### Scenario: Switch to the graph
- **WHEN** the user on the Notes list chooses Graph
- **THEN** the address becomes `/notes?view=graph`, the graph replaces the list under the same header, and Back returns to the list

#### Scenario: Remembered
- **WHEN** the user leaves Notes in Graph mode and later opens Notes from the sidebar on the same device
- **THEN** Notes opens in Graph mode

#### Scenario: Reload
- **WHEN** the user reloads `/notes?view=graph`
- **THEN** the graph is shown

#### Scenario: A phone starts in the Sheets
- **WHEN** the user opens Notes for the first time on a phone
- **THEN** the Sheets are shown, and choosing Stream from the page bar's menu keeps the Stream for later visits on that phone

#### Scenario: The key cycles
- **WHEN** the user on the Notes list presses `v` twice
- **THEN** the Stream is shown after the first press and the graph after the second

## MODIFIED Requirements

### Requirement: Notes page
The app SHALL have a Notes page at `/notes`, loaded on first use, that lists standalone notes (not deleted) and project notes (projects not deleted with a non-empty note, archived ones marked) of the current workspace, and task notes (tasks not deleted with a non-empty note, completed ones marked) only while the search field holds a `kind:task` chip, so a task's description, which is the task's details, never crowds out the notes the user wrote unless asked for; searching words SHALL look among the same notes, from local data only, sorted by the time the note itself last changed, newest first. In List mode, with no words and no token in the search field, pinned standalone notes SHALL be listed first under a **Pinned** heading in the user's favourites order, and every other note under a **Recent** heading in that sorted order; without pinned notes the list SHALL have no headings. It SHALL show the first 50 of the sorted notes and a Show more control that adds the next 50, with the number shown and the total beside it. Each row of the List SHALL be one line on a row grid shared by every row: the kind icon, the title, where the note lives (the standalone note's project, the task's project or Inbox, the project of a project note), its labels as at most two chips then "+n" in the style of task rows, and the relative time of the last change, right-aligned. Opening a note SHALL open the task with its note, the project with its note open for editing, or the standalone note. The page SHALL work offline and SHALL send nothing to the server. An empty page SHALL show one sentence and the New note action. The header SHALL hold the title, the note count, New note and Help, and SHALL keep a place among its actions for a view switch of the Notes page.

#### Scenario: Default list
- **WHEN** the user has 312 standalone and project notes and 900 tasks with a description, none pinned, and opens Notes in the List
- **THEN** the 50 most recently changed standalone and project notes are listed, newest first, without headings, with "50 of 312" and Show more, and no task is listed

#### Scenario: Pinned first
- **WHEN** the user has pinned the notes "Wi-Fi" and "Packing list" and opens Notes in the List
- **THEN** both are listed under Pinned in the pinned order, and the other notes follow under Recent, newest first, without repeating the pinned ones

#### Scenario: Search shows one list
- **WHEN** the user with pinned notes types `ferry` in the search field
- **THEN** the results are one ranked list without the Pinned and Recent headings

#### Scenario: One line per note
- **WHEN** the field holds the chip "kind: task" and a task note of "Call the plumber" in the project "Home" with the labels "errand" and "phone", changed two hours ago, is listed on a 1280 px screen
- **THEN** its row is one line with the task icon, "Call the plumber", "Home", the chips "errand" and "phone", and "2 h ago" at the row's end, aligned with the same columns of the rows above and below

#### Scenario: Where a note lives
- **WHEN** the field holds the chips "kind: note", "kind: task" and "kind: project", and the list holds a standalone note in "Renovation", a task note of a task without a project and a project note of "Garden"
- **THEN** their rows read "Renovation", "Inbox" and "Garden" in the place column

#### Scenario: A task's other change does not count
- **WHEN** the field holds the chip "kind: task" and the user changes the due date of a task whose note was last edited a month ago
- **THEN** the task's note keeps its place in the list

#### Scenario: Offline
- **WHEN** the device is offline and the user opens Notes
- **THEN** the list is shown from local data with no request and no error

#### Scenario: Open a project note
- **WHEN** the user opens a project note from the list
- **THEN** the project opens with its note in edit mode

#### Scenario: Task descriptions one chip away
- **WHEN** the user picks `kind:task` in the search field and reopens Notes the next day on the same device
- **THEN** both times the list shows task notes, completed ones marked, because the chip is remembered on the device

#### Scenario: A word in a task description
- **WHEN** a task "Charge headphones" has the description "the battery is at 37%" and the user types `battery` with no chip
- **THEN** the task is not listed; with the chip "kind: task" it is

### Requirement: Notes page on phones and from the keyboard
On a phone the page SHALL show the search field with its chips at the top (in Sheets and Stream mode once search is opened, or while it holds words or chips), the token suggestions in the same list under the field, and the note editor with the touch formatting row. A phone's row of the List SHALL be at least 48 px tall: the kind icon and the title, on one line when it fits and on two when it is longer, ending with an ellipsis after two (every line with Show full task titles on), and under the title one line with the time of the last change and where the note lives; the labels are left to the note. While the search field holds text the snippet SHALL have its own line between the title and that line. The kind icon and the row's menu SHALL stay beside the title's first line, the menu a touch target of at least 44 × 44 px. The row reads the device's copy and writes nothing, so it is the same offline. On a computer, `g e` SHALL open Notes, and on the page `q` SHALL create a note, `/` SHALL focus the search field, and `j`, `k` and Enter SHALL move and open as in lists; every control SHALL be reachable with Tab, every chip's remove button included. All page text SHALL be translated in the app languages.

#### Scenario: Phone filters
- **WHEN** the user on a 390 px phone opens Notes in the List, types `in:ren` and taps "Renovation" in the suggestions
- **THEN** a chip "in: Renovation" is in the field, the list shows only notes in Renovation, and every row is at least 48 px tall with its title above its time and place

#### Scenario: A long title on a phone
- **WHEN** the Notes list on a 360 px phone holds the note of the task "Paint the fence along the garden path before the neighbours come over", which has no project
- **THEN** the row shows the whole title on two lines beside the task icon, and "Inbox" with the time of the last change on one line under it

#### Scenario: A short title on a phone
- **WHEN** the list holds a standalone note "Ideas" on a 360 px phone
- **THEN** its row is the title on one line with the time under it, and its menu button beside the title is 44 × 44 px

#### Scenario: Keyboard only
- **WHEN** the user presses `g e`, then `/`, types `ferry`, presses Escape, `j` and Enter
- **THEN** Notes opens, the search finds the note, focus returns to the list, and the first result opens

#### Scenario: Another language
- **WHEN** the app language is Italian and the user opens Notes with no notes
- **THEN** the page title, the empty sentence and New note are in Italian

### Requirement: Pinning notes
The user SHALL pin and unpin a standalone note from its row menu, from the open note's header (its menu on a phone) and from the palette while the note is open. A pin SHALL be a favourite of the kind `note`, personal to the user (never shown to other members of a shared project), synced, and kept in the user's favourites order. A pinned note that is deleted SHALL not be shown as pinned and SHALL be pinned again when restored. Task notes and project notes SHALL not be pinnable from the Notes page. Pinning SHALL work offline and converge as the favourites preference does.

#### Scenario: Pin
- **WHEN** the user chooses Pin in the menu of the note "Wi-Fi"
- **THEN** "Wi-Fi" is among the first sheets, and under Pinned in the List and the sidebar, at once and on the user's other devices after sync

#### Scenario: Personal
- **WHEN** Anna pins a note of a project shared with Bob
- **THEN** Bob's Notes page does not show it as pinned

#### Scenario: Trash and restore
- **WHEN** a pinned note is moved to the Trash and later restored
- **THEN** it leaves Pinned while in the Trash and is pinned again after the restore

### Requirement: Sorting the list
The Notes page header SHALL offer, in its overflow menu, a Sort choice of **Last changed** (the default and the order of "Notes page"), **Created** and **Title**, each with a direction: newest first for the two times and A to Z for Title, reversed by choosing the checked order again and shown by an arrow beside it. Title SHALL compare the shown titles in the app language's collation with numbers in numeric order, untitled notes last in either direction; Created SHALL use a standalone note's creation time, a task note's task's creation time and a project note's project's creation time; ties SHALL fall back to the last change. The order SHALL apply in the Sheets and in the List, to every note but the pinned ones, when no words are searched, chips included, and in the List the heading of these notes SHALL name the order; pinned notes SHALL keep the user's pin order, and search words SHALL keep the search ranking. The order SHALL be stored on the device only, never synced or written as an operation, and SHALL work offline; with storage refused it SHALL hold for the visit. Graph mode SHALL ignore it.

#### Scenario: By title
- **WHEN** the user has the notes "Week 10", "Wi-Fi", "Week 2" and an untitled note, chooses Sort → Title in the List
- **THEN** the list reads "Week 2", "Week 10", "Wi-Fi", "Untitled note", under the heading "A–Z"

#### Scenario: Reverse
- **WHEN** the order is Title and the user chooses Title again
- **THEN** the list reads "Wi-Fi", "Week 10", "Week 2", "Untitled note", the heading reads "Z–A" and the arrow beside Title points the other way

#### Scenario: Created
- **WHEN** the note "Reading log" was created in January and edited today, and "Ideas" was created yesterday and not edited since, and the user chooses Created
- **THEN** "Ideas" is listed before "Reading log"

#### Scenario: Pinned keeps its order
- **WHEN** the user has pinned "Wi-Fi" then "Packing list" and sorts by Title
- **THEN** Pinned still lists "Wi-Fi" then "Packing list", and the other notes follow under "A–Z"

#### Scenario: Search ranks
- **WHEN** the order is Title and the user types `ferry`
- **THEN** the results are ranked as search ranks them, and clearing the words lists the notes A to Z again

#### Scenario: Chips keep the sort
- **WHEN** the order is Created and the field holds the chip "in: Renovation" with no words
- **THEN** the notes in Renovation are listed newest created first

#### Scenario: Per device
- **WHEN** the user sorts by Title on the laptop and opens Notes on the phone
- **THEN** the phone lists by Last changed, and the laptop still lists by Title after a reload, offline included

### Requirement: Ticking notes
In Sheets and List mode the Notes page SHALL let the user tick standalone notes with the keys and gestures of task lists (`bulk-actions` "Select tasks with the keyboard" and "Select with a pointer or on touch"): `x` or Space on the cursor row, `Shift+↓`/`Shift+↑` for a range, `Ctrl`/`⌘`+click and Shift+click, the grip on touch screens, `Ctrl`/`⌘`+`A` once a note is ticked, Escape to clear, and **Select notes** in the header's overflow menu to show the checkboxes without ticking. In the Sheets a ticked note SHALL carry the accent outline and a checked box, and while checkboxes show, choosing a sheet SHALL tick it. Task notes, project notes and notes the user may only read SHALL never be ticked: a range SHALL pass over them and select-all SHALL leave them out. While notes are ticked the page SHALL show the selection bar with the count, an Actions button and Clear. Selection SHALL be device state, never an operation or synced, SHALL be cleared when the user leaves the page or switches to Stream or Graph mode, and SHALL drop a ticked note that leaves the list.

#### Scenario: Tick a range
- **WHEN** the cursor is on the standalone note "Agenda 3 Nov" and the user presses `x`, then `Shift+↓` three times over the rows "Agenda 4 Nov", the task note "Call the plumber" and "Agenda 5 Nov"
- **THEN** the three standalone notes are ticked, the task note is not, and the bar reads "3 selected"

#### Scenario: Select all skips read-only notes
- **WHEN** the list shows ten standalone notes, two of them in a project where the user is a viewer, one is ticked and the user presses `Ctrl+A`
- **THEN** eight notes are ticked

#### Scenario: Leave the page
- **WHEN** four notes are ticked and the user presses `g t`
- **THEN** Today opens, and back on Notes nothing is ticked

### Requirement: Shelved notes leave the lists
A shelved note SHALL not be shown in the Sheets, the List (Pinned and Recent), the Stream, the Graph or the sidebar's Notes space (pinned or recent), while the search field holds no words and no `shelved` chip. Words typed in the search field, and the command palette, SHALL find shelved notes, and their sheets and rows SHALL say "Shelved". The search word `shelved` SHALL make a chip that lists only shelved notes, combined with other chips as usual; the page menu's "Shelved notes" adds or removes the same chip. On the shelf the header counts the shelved notes, the Stream shows no composer, and rows do not repeat the word "Shelved".

#### Scenario: Out of the List and the Stream
- **WHEN** the note "Trip to Lyon" is shelved
- **THEN** it is in neither the List nor the Stream nor the sidebar's recent notes

#### Scenario: Found by search
- **WHEN** the user types "Lyon" in the search field
- **THEN** "Trip to Lyon" is listed with the word "Shelved" on its row

#### Scenario: The shelf
- **WHEN** the user types `shelved` and it becomes a chip
- **THEN** only shelved notes are listed

### Requirement: Note details

The page of a standalone note SHALL offer **Details** in its header: a panel over the page (a sheet on a phone) with the tabs Outline (the note's headings; choosing one scrolls to it), Links (the items the note links to and the items that link to it), Versions (the versions of the note's text; choosing one opens it in the versions dialog; nothing is asked of the server before) and Info (words, tasks made from the note, when it was created and last changed). It SHALL open only when asked for and close with Escape, which returns focus to Details.

#### Scenario: Who links here
- **WHEN** the note "Thursday 18 December" links to "Kitchen planning call" and the user opens Links in the details of "Kitchen planning call"
- **THEN** "Thursday 18 December" is listed

#### Scenario: Out of the way
- **WHEN** the user opens Details, closes it and opens another note
- **THEN** the other note shows without its details

### Requirement: Note page

A standalone note opened from the Notes page SHALL open as its own page at every width, with Back to Notes, and on a computer when it last changed, Pin, Details and the note's menu in its header (Details and the menu on a phone). Its project and labels SHALL stand above its title, the page's largest text, and its text SHALL be in a reading column at most 42.5 rem wide in the middle of the page; where the page has room beside the column, pictures SHALL be wider than the text, and on a phone they SHALL reach the screen's edges. A daily note SHALL be drawn the same way.

#### Scenario: The margin
- **WHEN** the user opens "Kitchen planning call", which has the headings Agenda, Budget and Next steps, on a 1280 px screen
- **THEN** nothing but the outline's marks stands beside the text, and its links, versions and info are in Details

#### Scenario: A page to read
- **WHEN** the user opens "Lofoten in June", which has a photo, on a 1280 px screen
- **THEN** the title, the text and the photo share one centre, the photo wider than the text, with nothing in a column beside them

#### Scenario: A read-only note
- **WHEN** a viewer of a shared project opens one of its notes
- **THEN** the page is the same without the writing bar, and its title and text cannot be edited

### Requirement: One toolbar on a note page

An editable note on its page SHALL show one toolbar, over the foot of the page and in view at every scroll position: **Insert** first, which SHALL open every block available at the caret as a grid of named tiles (a sheet on a phone), then Bold, Italic, Link, Bullet list, Checklist and More formatting. On a phone the toolbar SHALL show only while the note's text has focus, above the keyboard; Insert SHALL show only its icon there, named for assistive technology, and Bullet list SHALL move into More formatting so the row fits without scrolling sideways. The toolbar SHALL NOT cover the end of the note, and SHALL NOT show in a read-only note or in Markdown mode. Typing "/" SHALL still work.

#### Scenario: A formula from Insert
- **WHEN** the user chooses Insert and then Formula
- **THEN** a formula block is inserted at the caret, as the "/" command Formula does

#### Scenario: Writing on a phone
- **WHEN** the user on a 390 px phone taps into a note's text, then closes the keyboard by leaving it
- **THEN** the toolbar comes up above the keyboard, and goes when the text loses focus

### Requirement: Previews leave out formulas and diagrams

The words a note shows in a list row, a search result or the Today sheet SHALL leave out the source of its formulas (math code blocks and display math) and diagrams (Mermaid code blocks); search SHALL still find their words.

#### Scenario: A budget formula
- **WHEN** a note holds the formula block `\text{total} = 4 \times 1250`
- **THEN** its row's words do not show `\text{total}`

## REMOVED Requirements

### Requirement: Notes home

**Reason**: the Sheets show Today, From your notes and the pinned notes as their first sheets, so a home above the list would show the same notes twice.
**Migration**: "The Sheets" holds Today, Add to today, From your notes and the pinned notes; the List opens on Pinned.

### Requirement: Notes open in the mode kept, else the List

**Reason**: Notes open on the Sheets, a fourth mode.
**Migration**: "Notes open in the mode kept, else the Sheets" keeps the other modes, their addresses and the key `v`.
