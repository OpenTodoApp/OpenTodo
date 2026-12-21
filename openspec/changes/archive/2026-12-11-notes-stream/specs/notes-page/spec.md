# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: List or Graph`
- TO: `### Requirement: List, Stream or Graph`

## MODIFIED Requirements

### Requirement: List, Stream or Graph
The Notes page header SHALL offer a List | Stream | Graph switch (on a phone, one control in the page bar that opens a menu of the three), the Notes space of the sidebar SHALL list Graph under All notes, and the key `v` on the page SHALL move to the next mode in that order. Graph mode SHALL be at `/notes?view=graph` and Stream mode at `/notes?view=stream`, and a standalone note open beside either at `/notes/<id>?view=graph` or `/notes/<id>?view=stream`, so the address can be shared, and Back and reload keep the mode. The last mode shown SHALL be kept on the device, never synced, and every way into Notes that names no mode (`g e`, the palette, the Tasks | Notes switch) SHALL open it, while the sidebar's All notes and Graph name theirs. With no mode kept, a phone SHALL open the Stream and a computer the List; storage being unavailable SHALL open the same. Every mode SHALL share the page's title, count and search field with its chips. Offline it works the same, since nothing is sent; there is nothing to converge.

#### Scenario: Switch to the graph
- **WHEN** the user on the Notes list chooses Graph
- **THEN** the address becomes `/notes?view=graph`, the graph replaces the list under the same header, and Back returns to the list

#### Scenario: Remembered
- **WHEN** the user leaves Notes in Graph mode and later opens Notes from the sidebar on the same device
- **THEN** Notes opens in Graph mode

#### Scenario: Reload
- **WHEN** the user reloads `/notes?view=graph`
- **THEN** the graph is shown

#### Scenario: A phone starts in the Stream
- **WHEN** the user opens Notes for the first time on a phone
- **THEN** the Stream is shown, and choosing List from the page bar's menu keeps the List for later visits on that phone

#### Scenario: The key cycles
- **WHEN** the user on the Notes list presses `v` twice
- **THEN** the Stream is shown after the first press and the graph after the second

## ADDED Requirements

### Requirement: The Stream
The Stream SHALL show the standalone notes the page lists (the search field's chips apply) as entries grouped under a bar for the day each note was written, Today, Yesterday and then the date, with the day's number of notes, newest day and newest note first. Each entry SHALL show the note's title in semibold when it has one, then its text rendered as in a read-only note, cut after 8 lines with **Show more** (and **Show less** once expanded), then one line with the time it was written, its project, its labels as chips, a pin mark when pinned, and, revealed on hover or focus and always shown on touch, Pin and the note's menu. Activating an entry SHALL open the note as a row of the List does, docked beside on a computer and as its own page on a phone, and `j`/`k`, the arrows, Enter and `p` SHALL work on entries as on rows. While the search field holds words, the matches SHALL be shown in their ranking without day bars. The Stream SHALL show 50 entries, then Show more with the number shown and the total. It reads local data only, so it works offline and follows notes written on other devices after sync.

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
