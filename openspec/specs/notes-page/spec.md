# notes-page Specification

## Purpose
The Notes page: one place that lists task notes, project notes and standalone notes newest change first, filters and paginates them, and searches them on the device over the decrypted text with highlighted snippets, offline included, with phone and keyboard behaviour.

## Requirements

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

### Requirement: Searching notes on the device
The page SHALL have a search field that finds notes whose title or text contains every word typed, ignoring case and accents, with quoted words matched as a phrase and Markdown syntax ignored, among the notes the field's tokens keep. The search SHALL run on the device over the decrypted text, offline included, and SHALL send nothing to the server. Each result SHALL show, on its one line after the title, a snippet of the text around the first match with every matched word highlighted, as plain text. Results SHALL list title matches first, then by the number of matched words, then by the last change, paginated 50 at a time.

#### Scenario: Find a word in a long note
- **WHEN** a standalone note "Trip" contains "the ferry leaves at 7" and the user types `ferry`
- **THEN** "Trip" is listed with the snippet "…the **ferry** leaves at 7…" after its title on the same line, the word highlighted

#### Scenario: Accents and case
- **WHEN** a note contains "Café Müller" and the user types `cafe muller`
- **THEN** the note is found

#### Scenario: Encrypted and offline
- **WHEN** an encrypted account is unlocked on an offline device and the user searches a word that only occurs in a note's body
- **THEN** the note is found and nothing is sent

#### Scenario: Formatting ignored
- **WHEN** a note contains `**oat** milk` and the user types `"oat milk"`
- **THEN** the note is found and the snippet shows "oat milk" without asterisks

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

### Requirement: Search tokens
The search field SHALL accept filter tokens beside words, each shown as a chip with a remove button once complete: `in:<project>` or `#<project>` (the note lives in that project or a sub-project of it: a standalone note's own project, a task note's task's project, a project note's project), `@<label>` or `label:<label>` (the standalone note or the task carries that label), `kind:note`, `kind:task` or `kind:project`, `linked:<note>` (the items linked with that standalone note in either direction, as Linked references and the note's links read them, `note-links`), `orphan` (standalone notes nothing the user can read links to), `pinned` (pinned standalone notes), and `changed:` followed by `<` or `>` and a number of days, weeks or months (`<7d`, `>2w`, `>3m`), by `today` or `yesterday`, or by a date `YYYY-MM-DD` with an optional `<` or `>` (on, before or after that day in the viewer's day). Names SHALL match ignoring case and accents and MAY be quoted. Tokens of different keys SHALL all apply; tokens of the same key SHALL keep a note that matches any of them. A token SHALL become a chip when it is complete and followed by a space, when it is picked from the suggestions or when it is pasted; Backspace in an empty field SHALL remove the last chip. While a token's value is typed, the matching values SHALL be suggested under the field (projects with their path, labels with their colour, standalone notes by title, the kinds, date forms), moved through with the arrows and picked with Enter, Tab or a click; while a word of two letters or more starts a key, the key SHALL be suggested and Tab SHALL complete it, without changing what Enter does. A chip SHALL keep naming its project, label or note after a rename, and SHALL match nothing once it is deleted. The chips, not the words, SHALL be remembered on the device; filters stored by an earlier version SHALL be converted once into chips. Tokens SHALL be matched on the device over local data and decrypted text, offline included, and SHALL send nothing to the server; there is nothing to converge beyond the notes, labels and projects themselves.

#### Scenario: Project with sub-projects
- **WHEN** the project "House" has the sub-project "Kitchen", and the user types `in:House ` in the search field
- **THEN** a chip "in: House" replaces the text, and the list keeps the notes of tasks in House and Kitchen, the standalone notes in either and the project notes of both

#### Scenario: Labels like the task filter
- **WHEN** a standalone note and a task note carry the label "errand" and the user types `@err`, then picks "errand" from the suggestions
- **THEN** a chip "@ errand" is in the field and both notes are listed, and project notes are not

#### Scenario: Two labels
- **WHEN** the field holds the chips "@ errand" and "@ phone"
- **THEN** notes with either label are listed

#### Scenario: Kind and age
- **WHEN** the user types `kind:note changed:<7d `
- **THEN** two chips are in the field and only standalone notes changed in the last seven days are listed

#### Scenario: Linked with a note
- **WHEN** the note "Trip" links to "Packing list" and is linked from the task "Book ferry", and the user picks "Trip" after `linked:`
- **THEN** "Packing list" and the note of "Book ferry" are listed, and "Trip" itself is not

#### Scenario: Orphans
- **WHEN** the note "Trip" is linked from a task, the note "Ideas" links to "Trip" but nothing links to "Ideas", and the user types `orphan `
- **THEN** "Ideas" is listed and "Trip" is not

#### Scenario: Remove a chip
- **WHEN** the field holds the chips "kind: note" and "pinned", the words are empty and the user presses Backspace
- **THEN** the "pinned" chip is removed and the list keeps every standalone note

#### Scenario: Enter still opens
- **WHEN** the user types `pin`, which starts the key `pinned`, and presses Enter
- **THEN** the first note matching the word "pin" opens and no chip is added

#### Scenario: Filters of an earlier version
- **WHEN** a device that stored the Source "Standalone only" and the project "Renovation" opens Notes for the first time after the update
- **THEN** the field holds the chips "kind: note" and "in: Renovation", and the list is the one those filters showed

#### Scenario: Renamed project
- **WHEN** the field holds the chip "in: Renovation" and the project is renamed "House works" on another device
- **THEN** after sync the chip reads "in: House works" and keeps the same notes

#### Scenario: Encrypted and offline
- **WHEN** an encrypted account is unlocked on an offline device and the user types `@errand ferry`
- **THEN** the notes with that label whose decrypted text contains "ferry" are listed and no request is made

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

### Requirement: Search operators
The words of the Notes page search SHALL accept two operators beside words and quoted phrases: `OR` in capitals, standing alone outside quotes, between two words or phrases, which keeps a note that contains either of them; and the prefixes `title:` and `text:` directly before a word or phrase, which limit it to the note's title or to its text. Words separated only by spaces SHALL all have to match, as without operators, so `lisbon ferry OR train` keeps notes containing "lisbon" and either "ferry" or "train". `or` in lower case, `OR` inside quotes, and a prefix without a value SHALL be ordinary words; an `OR` at the start or end, or two in a row, SHALL be ignored. A query without operators SHALL match and rank exactly as before. Ranking SHALL count a word as a title match only when it matched in the title. Snippets SHALL highlight the words that matched in the text. The key suggestion SHALL offer `title:` and `text:` like the token keys, without turning them into chips. Matching SHALL run on the device over the decrypted text, offline included, and SHALL send nothing to the server; there is nothing to converge.

#### Scenario: Either word
- **WHEN** the note "Trip" contains "ferry", the note "Commute" contains "train", the note "Garden" contains neither, and the user types `ferry OR train`
- **THEN** "Trip" and "Commute" are listed and "Garden" is not

#### Scenario: OR with other words
- **WHEN** "Trip" contains "lisbon" and "ferry", "Commute" contains "train" but not "lisbon", and the user types `lisbon ferry OR train`
- **THEN** only "Trip" is listed

#### Scenario: Lower-case or is a word
- **WHEN** the user types `ferry or train`
- **THEN** only notes containing all three words "ferry", "or" and "train" are listed

#### Scenario: Title only
- **WHEN** the note "Wi-Fi" has the password in its text and the notes "Router" and "Guests" mention "wifi" in their text, and the user types `title:wifi`
- **THEN** only "Wi-Fi" is listed

#### Scenario: Text only with a phrase
- **WHEN** the note "Oat milk brands" has no "oat milk" in its text and the note "Groceries" has "oat milk" in its text, and the user types `text:"oat milk"`
- **THEN** only "Groceries" is listed, with "oat milk" highlighted in its snippet

#### Scenario: Prefix without a value
- **WHEN** the user types `title: ferry`
- **THEN** notes containing the words "title:" and "ferry" are searched, as two ordinary words

#### Scenario: Offline and encrypted
- **WHEN** an encrypted account is unlocked on an offline device and the user types `title:passport OR title:visa`
- **THEN** the notes with either word in their decrypted titles are listed and no request is made

### Requirement: Changed within a date range
The `changed:` token SHALL also accept a range `YYYY-MM-DD..YYYY-MM-DD`, keeping the notes whose last change falls on a day from the first date to the second, both included, in the viewer's time zone; a range written backwards SHALL be read in date order, and a range with one end left out SHALL keep the notes changed on or after, or on or before, the given day. A complete range SHALL become a chip like the other `changed:` forms, and the date suggestions SHALL offer "This month" and "Last month" as ranges. The chip SHALL be remembered on the device like the other chips. The range SHALL be matched on the device over local data, offline included, and SHALL send nothing to the server.

#### Scenario: October
- **WHEN** the note "Trip" changed on 2026-10-14, "Taxes" on 2026-11-02 and "Ideas" on 2026-09-30, and the user types `changed:2026-10-01..2026-10-31 `
- **THEN** a chip "changed: 1 Oct – 31 Oct 2026" is in the field and only "Trip" is listed

#### Scenario: Both ends included
- **WHEN** a note changed at 23:30 on 2026-10-31 in the viewer's time zone and the field holds `changed:2026-10-01..2026-10-31`
- **THEN** the note is listed

#### Scenario: Backwards and open
- **WHEN** the user types `changed:2026-10-31..2026-10-01`, and later `changed:2026-10-01..`
- **THEN** the first keeps the same notes as the October range, and the second keeps every note changed on 1 October 2026 or later

#### Scenario: Last month from the suggestions
- **WHEN** on 2026-11-12 the user types `changed:` and picks "Last month"
- **THEN** the chip covers 1 to 31 October 2026

### Requirement: Templates on the Notes page
A template's row SHALL carry the quiet word "Template" after its title on the row's title track, and an open template SHALL show **Use template** as its first action and the same word in its header. The search field SHALL accept the token `template`, which keeps only templates and combines with the other tokens of `notes-page` "Search tokens" as they combine with each other; it SHALL work on the device, offline and with encryption. New note SHALL be a split button whose second part, From template…, is also reached with `Shift+Q` on the page, registered in the shortcut registry without a conflict.

#### Scenario: Only templates
- **WHEN** the user types `template ` in the search field and has three templates among 200 notes
- **THEN** the chip `template` is shown and the list holds the three templates

#### Scenario: Use from the open template
- **WHEN** the user opens the template "1:1" and chooses Use template
- **THEN** a new note is created from it and opens, and the template stays as it was

#### Scenario: Keyboard
- **WHEN** the user presses `Shift+Q` on the Notes page while no text field has focus
- **THEN** From template… opens with its Combobox focused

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

### Requirement: Actions on ticked notes
`.` outside text fields, or the Actions button, SHALL open a menu titled with the count offering **Move to project** (`m`), **Labels** (`Shift+L`), **Pin** or **Unpin** (`p`), **Turn into tasks** and **Move to Trash** (Delete) last in the danger colour, each with its key shown. Move to project SHALL set each note's project, and a note that would change sharing scope SHALL be copied into the new project and the original moved to the Trash, as for one note, after the review of changes that task moves show (shown only when some note changes scope). Labels SHALL follow the rule of task bulk labels: a label carried by every ticked note is removed from each, otherwise it is added to each note lacking it, each note's labels read just before writing. Pin SHALL pin every ticked note and Unpin, offered when all are pinned, SHALL unpin them, in the user's favourites. Turn into tasks SHALL turn each note into a task as the single action does. Move to Trash SHALL trash every ticked note, asking the shared confirmation first for more than twenty. Each action SHALL be written as one batch of operations applied locally first, queued while offline, and converging per note and field by last-writer-wins and the document by merging, like single edits.

#### Scenario: Move to an archive project
- **WHEN** twelve personal notes are ticked, the user presses `m` and picks the personal project "Archive"
- **THEN** the twelve notes are in Archive at once, in one batch, on every device after sync, and the toast reads "12 notes moved to Archive"

#### Scenario: Move into a shared project is reviewed
- **WHEN** two personal notes are ticked and the user moves them to the shared project "Renovation"
- **THEN** a review lists both as "copied into Renovation", marked shared; Enter copies them into Renovation and moves the originals to the Trash in one batch

#### Scenario: Label several
- **WHEN** three notes are ticked, one already labelled "reference", and the user picks "reference" with `Shift+L`
- **THEN** the other two gain "reference" and the first keeps its labels

#### Scenario: Pin several
- **WHEN** three unpinned notes are ticked and the user presses `p`
- **THEN** all three are listed under Pinned, after the notes pinned before

#### Scenario: Turn into tasks
- **WHEN** two notes in "Work" are ticked and the user chooses Turn into tasks
- **THEN** two tasks in Work carry the notes' titles, text and labels, and the two notes are in the Trash, in one batch

#### Scenario: Offline
- **WHEN** the device is offline, five notes are ticked and the user labels them "2025"
- **THEN** the labels show at once, survive a reload, and reach other devices on the next sync

#### Scenario: Concurrent edit converges
- **WHEN** a batch moves ten notes to Archive while a phone, offline, renames one of them, and both sync
- **THEN** every device shows that note in Archive with the new title

### Requirement: Undo a note bulk action
After a bulk action on notes a toast SHALL name it with an Undo control, for ten seconds, and for fifteen seconds with a "Show Trash" control after trashing; the control, or `Ctrl`/`⌘`+`Z` outside a text field while the toast shows, SHALL restore the previous values as one new batch, offline included, with the rules of `bulk-actions` "Undo a bulk action in one step": a field changed again since is skipped and its note named, the copies of a cross-scope move go to the Trash and the originals come back, and the tasks made by Turn into tasks go to the Trash and their notes come back.

#### Scenario: Undo a move
- **WHEN** the user moved twelve notes to Archive and activates Undo
- **THEN** each note is back in its previous project on every device after sync

#### Scenario: Undo turn into tasks
- **WHEN** the user turned two notes into tasks and presses `Ctrl+Z` while the toast shows
- **THEN** the two tasks are in the Trash and the two notes are back where they were

#### Scenario: Changed since
- **WHEN** the user labelled five notes, another device then removed the label from one of them, and the user activates Undo after sync
- **THEN** the label is removed from the other four and the toast names the note that was skipped

### Requirement: Files show in the notes list
A row of the notes list SHALL show, after the note's title, a paperclip and the number of the note's live files when it has any: a standalone note's own files, and for a task's note the task's files, its comments' files included. A row without files, and a project note, SHALL show none. The paperclip SHALL be named with the number of files ("2 attachments") for assistive technology, and the number SHALL follow a file added or removed on any device without a reload.

#### Scenario: A note with files
- **WHEN** the standalone note "Recipe" holds two files and the note "Ideas" none
- **THEN** the row "Recipe" shows a paperclip and 2, named "2 attachments", and the row "Ideas" shows no paperclip

#### Scenario: A task's note
- **WHEN** the task "Plan the trip" has notes and one attached file
- **THEN** its row in the notes list shows a paperclip and 1

#### Scenario: A file added
- **WHEN** a third file is added to "Recipe"
- **THEN** its row shows 3 without a reload

### Requirement: No floating add action on an open phone note
Below 768 px, while a standalone or daily note is open, the floating add action SHALL be hidden, including when its chrome is drawn by the native frame. The tab bar and the note's Back action SHALL remain. Back SHALL return to Notes without creating another note, retaining pending title and body edits through the existing automatic save, locally and offline; edits SHALL sync and converge through the existing note operations. On Notes without an open note, the plus SHALL start a note and a new blank note's title SHALL receive focus for typing. Desktop controls and task capture SHALL keep their existing behavior.

#### Scenario: Back after typing
- **WHEN** a person on a 390 px phone edits a new note's title and body and immediately activates Back
- **THEN** no floating plus is offered while editing, Notes opens with its plus restored, and the same note retains the final title and body

#### Scenario: Offline and read-only notes
- **WHEN** a person opens an existing note offline, whether editable or read-only
- **THEN** no floating add action is offered, Back returns without creating a note, read-only content cannot be edited, and any allowed edits survive reopening and sync normally when connectivity returns

#### Scenario: Daily note
- **WHEN** a person opens a daily note on a phone
- **THEN** the floating add action is hidden and Back remains available

#### Scenario: Start the next note
- **WHEN** a person returns to Notes and activates its plus
- **THEN** one new blank note opens with title focus and no floating add action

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

### Requirement: Writing in the Stream
The Stream SHALL start with a composer: one field with the placeholder "New note" that grows with its text, in the place a task list keeps its quick add, which takes the place of the header's New note in this mode; `q` SHALL focus it. While the field has focus or holds text, a row under it SHALL show the project and labels it read and a **Save** button. The field SHALL read `#name` as the note's project and `@name` as a label, matched as quick add matches them, only when the name is an existing project the user may write in or an existing label; the first project wins, each chip can be dismissed to keep its token as text, and tokens inside inline code or a code block are never read. Cmd/Ctrl+Enter or Save SHALL create a standalone note, without a title, whose text is the field's text without the read tokens, in the read project (else the project of the search field's first `in:` chip the user may write in, else none) and with the read labels (else the labels of the search field's label chips), as one undoable step with an Undo toast; the field SHALL then be emptied and keep focus. Esc SHALL leave the field and keep its text as a draft on the device, never synced, shown again the next time the Stream opens. Nothing is sent but the new note's operations, so it works offline and converges like any new note.

#### Scenario: A quick thought with a project and a label
- **WHEN** the user types `Paint the hall #home @idea` in the composer and presses Cmd/Ctrl+Enter
- **THEN** a note with the text "Paint the hall", in the project Home and with the label idea, appears under Today, and the field is empty with the caret in it

#### Scenario: A name that is not a project
- **WHEN** the user types `Ask @bob about #nowhere` and there is no label bob and no project nowhere
- **THEN** no chip is shown and the note is saved with exactly that text

#### Scenario: The draft is kept
- **WHEN** the user types half a sentence, presses Esc and later opens the Stream again on the same device
- **THEN** the field holds the half sentence

### Requirement: Untitled notes go by their first line
Wherever the Notes page's List, the Notes space of the sidebar and the command palette name a standalone note whose title is empty, they SHALL show the note's first line of words instead, without the Markdown that starts a line (heading, list, check box or quote markers) or marks words, shortened with an ellipsis when long, and "Untitled note" only when the note has no words. Nothing is written: the title stays empty.

#### Scenario: A note written in the Stream
- **WHEN** the user saved "Paint the hall" from the Stream's composer and looks at the List
- **THEN** the row reads "Paint the hall"

### Requirement: Task count on Stream entries
A Stream entry SHALL show, in its meta line, how many open tasks were made from the note ("1 task", "2 tasks"), and nothing when there are none. Done and deleted tasks SHALL not be counted.

#### Scenario: Count
- **WHEN** two tasks were made from a note and one of them is done
- **THEN** the note's Stream entry reads "1 task" in its meta line

#### Scenario: All done
- **WHEN** every task made from a note is done
- **THEN** the entry shows no task count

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

### Requirement: New note from anywhere
The command palette's New note SHALL open the Stream's composer in a dialog over the current screen, with the same field, the same reading of `#project` and `@label` and the same draft. Saving SHALL create the note as the Stream does, with its Undo, and close the dialog; Esc SHALL close it and keep the draft. On the Notes page in Stream mode, New note SHALL focus the page's composer instead.

#### Scenario: A thought while planning
- **WHEN** the user is on Upcoming, opens the palette, picks New note, types `Ask about the tiles #home` and presses Cmd/Ctrl+Enter
- **THEN** a note "Ask about the tiles" in Home exists, the dialog closes and Upcoming is as it was

### Requirement: Dictation in the composer
Where quick add offers dictation, the Stream's composer SHALL show the same microphone in its tool row while the field has focus or text. Dictated words SHALL go in at the caret, keeping line breaks.

#### Scenario: Dictate a note
- **WHEN** the user selects the microphone in the composer and says a sentence
- **THEN** the sentence appears in the field at the caret, ready to save

### Requirement: The assistant on the open note
Where the assistant is available on the server and the person consented, the command palette SHALL offer, while a standalone note is open, **Propose labels**, and, while text is selected in that note, **Shorten**, **Rephrase** and **Extend**. Each SHALL send the assistant a fixed instruction about the open note, naming the note by id and carrying the selected text as untrusted material, and SHALL show the proposal for review even where small changes apply without review. Nothing SHALL be offered where the assistant runs on the device.

#### Scenario: Shorten a passage
- **WHEN** the user selects a long paragraph in an open note, opens the palette and picks Shorten
- **THEN** the assistant opens with the request sent and proposes a change to that note that the user can review, apply or discard

#### Scenario: No selection
- **WHEN** a note is open with nothing selected
- **THEN** the palette offers Propose labels but not Shorten, Rephrase or Extend

### Requirement: Nearby notes
Under an open standalone note, the page SHALL show "Nearby": up to three other live standalone notes that share at least two distinctive words with it (words of four or more letters found in at most a fifth of the notes), the best first, computed on the device without the assistant. Templates, shelved notes and notes in the Trash SHALL not be offered. Nothing SHALL be drawn when no note qualifies.

#### Scenario: Related notes
- **WHEN** the open note mentions "terracotta tiles grout" and another note mentions "grout for the terracotta floor"
- **THEN** that note is listed under Nearby and opens when picked

### Requirement: Notes list with snippets

Each row of the notes list SHALL show the note's title, when it last changed, up to two lines of its text as plain text and its project, on a computer and on a phone.

#### Scenario: A note's row
- **WHEN** the note "Budget 2027" in the project Home starts with "Kitchen 5 600 €"
- **THEN** its row shows the title, the time, "Kitchen 5 600 €…" on at most two lines and Home

### Requirement: Open notes as tabs

From 768 px the note page SHALL show the notes left open on this device as tabs above the note once two or more are open, at most five, the open note always among them, each named by its current title. Choosing a tab SHALL open its note; closing the open note's tab SHALL open the next tab, or return to the list when none is left.

#### Scenario: Back to an earlier note
- **WHEN** the user opens "Budget 2027", then "Books for the winter", then chooses the tab "Budget 2027"
- **THEN** "Budget 2027" opens and both tabs stay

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

### Requirement: Stream entries as cards

Each Stream entry SHALL be drawn as a card with space between entries and before each day's heading. A drawn formula, diagram or code block in an entry SHALL be cut with the entry, never scrolled inside it.

#### Scenario: A long formula
- **WHEN** a Stream entry holds a formula wider than the entry
- **THEN** no scroll bar shows inside the entry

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

### Requirement: From a project's notes to its tasks
When Notes is narrowed to exactly one project, the page SHALL show under the search field how many open tasks the project has, as a link that opens the project's page. It SHALL count from the device's own data and SHALL NOT be drawn when the project has no open tasks or more than one project narrows the list.

#### Scenario: Back to the tasks
- **WHEN** Notes is narrowed to "Birthday dinner", which has two open tasks
- **THEN** "2 open tasks" shows under the search field and opens the project's page

#### Scenario: Nothing to do
- **WHEN** the narrowing project has no open tasks
- **THEN** no link is shown

### Requirement: A note row's menu at the pointer
A right-click on a row of the Notes list SHALL open the note's menu at the pointer, as a task row's menu opens, and SHALL keep the browser's own menu away. The row's More button SHALL still open the menu at the button, a right-click raised by a touch long press SHALL open it as before, and closing the menu SHALL return the focus to the row when nothing else took it.

#### Scenario: Right-click on a wide window
- **WHEN** the Notes list is shown in a 1600 px window and the person right-clicks a row 300 px from its start
- **THEN** the note's menu opens beside the pointer, not at the row's end

#### Scenario: The More button
- **WHEN** the person clicks a row's More button
- **THEN** the menu opens at the button

#### Scenario: Escape
- **WHEN** the menu opened by a right-click is closed with Escape
- **THEN** the focus is on the row's open control
