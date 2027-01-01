# rich-text-editing Specification

## Purpose
Defines rich text for long-form fields, starting with task notes: the formatting available, how the document is stored as a mergeable value in the operation log so concurrent edits from several devices converge without losing text, and how a plain-text projection keeps the API, export and older clients working.

## Requirements

### Requirement: Rich-text notes editor
The task page (and the docked panel) SHALL edit notes as rich text supporting paragraphs, headings, bold, italic, strikethrough, inline code, links, bullet, numbered and check lists, block quotes, code blocks, tables, images from the task's attachments and mentions of members. Every formatting action SHALL be reachable from the keyboard and from a slash command menu, Markdown-style input rules SHALL apply formatting while typing, and the editor's keys SHALL be listed in the keyboard cheat sheet's editing section. Edits SHALL apply locally and offline immediately and SHALL be recorded as operations, converging with other devices under the document merge rules of this capability. The same editor SHALL be used wherever this app edits rich text (project notes, the comment composer), so a feature works the same in every place it is offered.

#### Scenario: Format with the keyboard
- **WHEN** the user selects text in the notes and presses the bold shortcut, or types `- ` at the start of a line
- **THEN** the selection becomes bold, or the line becomes a bullet item, with no mouse interaction

#### Scenario: Edit offline
- **WHEN** the device is offline and the user edits a note
- **THEN** the change is visible immediately, survives a reload, and is uploaded on the next successful sync

#### Scenario: Checklist item toggled
- **WHEN** the user toggles a check-list item in the notes
- **THEN** its checked state is saved as part of the note and shows the same on every device after sync

#### Scenario: Quote and code block
- **WHEN** the user types `> ` at the start of a line, or ```` ``` ```` and Enter
- **THEN** the line becomes a block quote, or a code block that keeps text verbatim without input rules, and the projection shows `> ` and a fenced block

### Requirement: Notes stored as a mergeable document
A task SHALL have an additional field `notes_doc` holding the note as an opaque, encoded text document whose encoding merges concurrent edits deterministically. It SHALL travel as an ordinary operation value: validated as an encoded string, stored per field with the existing winner rule, synced, exported and accepted by the REST API. A task created without notes SHALL have an empty `notes_doc`, and offline devices SHALL keep editing their local document until they can sync.

#### Scenario: Default on creation
- **WHEN** a task is created with only a title
- **THEN** its `notes_doc` is empty and its `description` is the empty string

#### Scenario: Invalid document value
- **WHEN** a sync batch or REST write carries a `notes_doc` that is not a correctly encoded document
- **THEN** the write is rejected with a 400 error (`invalid_op` for sync, `invalid_input` for REST) and no field changes

#### Scenario: New device catches up
- **WHEN** a device with an empty cursor syncs
- **THEN** it receives the current `notes_doc` of every task and renders the same rich text as the other devices

### Requirement: Concurrent note edits converge without loss
When devices edit the same note concurrently, the note after sync SHALL contain every device's insertions and deletions, merged character by character, identically on every device and in the server's stored value. A device receiving a document that differs from its own SHALL merge the two and SHALL publish the merged document only when the merge added something the received document lacked, so merging identical documents produces no further operation.

#### Scenario: Two paragraphs added offline
- **WHEN** device A appends a paragraph to a note while offline and device B appends a different paragraph to the same note while offline, then both sync
- **THEN** every device and the REST representation show the note with both paragraphs

#### Scenario: Edit and delete overlap
- **WHEN** device A deletes a sentence while device B bolds a word inside a different sentence of the same note, and both sync
- **THEN** the sentence is gone and the word is bold on every device

#### Scenario: Merge terminates
- **WHEN** two devices both receive each other's merged documents
- **THEN** neither publishes a further operation for that note and the field's winner is stable on every device

### Requirement: Plain-text projection kept in sync
The `description` field SHALL remain the plain-text projection of the note, rendered as Markdown, and SHALL be written in the same mutation as `notes_doc` whenever the document changes, so API clients, the export, list previews and older clients keep seeing readable text. The projection SHALL be derived deterministically from the merged document, so after convergence every device holds the same `description`. A table SHALL project to a pipe table with one line per row and `|` escaped inside cells, an image to `![alt](attachment:<id>)`, a mention to `@name`, a block quote to `> ` lines and a code block to a fenced block with its language, so the projection reparses into the same document.

#### Scenario: API reads formatted notes
- **WHEN** a note contains a heading, a bold word and a check list, and a script fetches the task through the REST API
- **THEN** `description` contains the equivalent Markdown text and `notes_doc` the encoded document

#### Scenario: Export after concurrent edits
- **WHEN** two devices edited the same note concurrently and both have synced
- **THEN** the export's `description` for that task contains the text of both edits

#### Scenario: Table projection
- **WHEN** a note holds a table with the header "Item | Cost" and one row "Paint | 40"
- **THEN** `description` contains `| Item | Cost |`, a separator row and `| Paint | 40 |`, and a PATCH of that text through the API folds back into the same table

### Requirement: Plain-text writes fold back into the document
When `description` is changed by a writer that does not update `notes_doc` (REST API, older client) and that change is newer than the document's last change, the client SHALL replace the document content with the text parsed as Markdown and publish the resulting document and projection pair. An older plain-text write SHALL NOT override a newer document. The rule runs offline on whichever device next opens the note, and all devices converge through the merge rules.

#### Scenario: Script edits the note
- **WHEN** a script PATCHes `description` with `"- [ ] call the plumber"` and a device syncs afterwards
- **THEN** the device shows a check-list item with that text and the next sync carries a matching `notes_doc`

#### Scenario: Stale plain-text write loses
- **WHEN** a plain-text write to `description` older than the latest document edit arrives after it
- **THEN** the document is unchanged and `description` is re-projected from the document

### Requirement: Document size limits
A `notes_doc` value SHALL be accepted up to 256 KB encoded; larger values SHALL be rejected as invalid. Its `description` projection, an ordinary value, SHALL be accepted up to 64 KB measured as the UTF-8 bytes of its JSON string, on the server and on every device alike, so text in any script reaches the limit at the same point everywhere. The editor SHALL warn the user before either limit is reached and SHALL refuse further input at the limit rather than producing an operation the server will reject. Offline edits SHALL be subject to the same limits so a pending outbox can never be refused for size. The document SHALL always travel and the projection only when it fits: when a device publishes on its own (merging a received document, re-projecting a note, folding an append) and the projection would be over the limit, it SHALL publish the merged document without a projection when the merge added to it, and nothing otherwise, so every device's insertions still reach every device, a note that already holds such a document stops producing refused operations on every device, offline and online alike, and the server's projection stays the last one accepted. A projection fits when it is within the cap that applies to the account: on an account with end-to-end encryption also the plaintext cap of an encrypted value (48,000 bytes), and a document its encrypted cap, for every automatic write alike. Applying received operations SHALL NOT fail because a merged note cannot be published: such a note keeps the newer document, the other device's edit not merged into it, and the other notes of the batch are still published. A local edit whose projection does not fit SHALL be saved and published as its document alone when it does not make the note longer; only an edit that makes the note longer past the limit is refused.

#### Scenario: Oversized document rejected
- **WHEN** a sync batch carries a `notes_doc` larger than 256 KB
- **THEN** the response is 400 with code `invalid_op` and nothing from the batch is stored

#### Scenario: Editor approaches the limit
- **WHEN** a note grows past 90% of the limit
- **THEN** the editor shows a size warning, and at the limit further insertions are refused

#### Scenario: Non-Latin note at the projection limit
- **WHEN** a note holds 30,000 Cyrillic letters (60 KB in UTF-8) and the user pastes 5,000 more
- **THEN** the edit is refused with the "too large to save" message and no operation is queued

#### Scenario: Two offline edits whose merge is over the projection limit
- **WHEN** a shared note holds 25,000 Cyrillic letters, two devices each add 4,000 more offline (each edit fits alone), and both sync
- **THEN** nothing is refused, both devices show both additions, and the devices stop sending

#### Scenario: A note already over the projection limit
- **WHEN** the server holds a note whose document projects to more than 64 KB beside an older, shorter projection, and two devices sync
- **THEN** neither device sends the note's pair, nothing is refused, and each device keeps the full document

#### Scenario: An encrypted note near the size limit syncs its document
- **WHEN** an account with end-to-end encryption holds a note of 30,000 bytes, two devices each add 12,000 bytes offline, and both sync
- **THEN** nothing is refused, both devices keep syncing, and each device's document holds both additions, its projection not sent while it is over 48,000 bytes

#### Scenario: Shortening a long note is saved
- **WHEN** a note's projection is over 64 KB and the user deletes a paragraph, leaving it still over the limit, then closes the note
- **THEN** the deletion is saved and sent as the document alone, and typing more text into that note is refused with the "too large to save" message

### Requirement: Remote edits while editing
When a merged document arrives while the user is editing the same note, the editor SHALL apply the remote change in place without discarding unsaved typing, without resetting the caret to the start or end, and without flashing the content. With a live update channel connected, a collaborator's change SHALL appear about 3 seconds after the collaborator stops typing (within 5 seconds against a local server), and at least once a minute while the collaborator keeps typing; without a live channel, on the next sync exchange.

#### Scenario: Co-editing one note
- **WHEN** device A is typing in a note and device B inserts text above the caret
- **THEN** device A shows B's text, A's caret stays on the character it was on, and A's in-progress typing is intact

#### Scenario: Collaborator pauses
- **WHEN** device B types a paragraph into a shared task's note and stops, while device A has the same note open with the live channel connected
- **THEN** device A shows the paragraph within 5 seconds of B's last keystroke

### Requirement: Compatibility with plain-text clients
A client that knows only `description` SHALL keep working: it SHALL continue to read readable text, its writes SHALL be folded into the document by any rich-text client that later touches the note, and it SHALL never cause the document to be rejected or reset. Rich-text clients SHALL ignore unknown formatting features from newer documents rather than failing to open the note.

#### Scenario: Older client edits a task
- **WHEN** a device running a build without rich text changes a task's `description` and syncs
- **THEN** the text appears in the note on rich-text devices and the task's other fields are unaffected

#### Scenario: Unknown formatting
- **WHEN** a newer client stores a formatting mark this client does not know
- **THEN** the note still opens and the unknown mark is preserved through the merge, not stripped

### Requirement: Slash command menu
Typing `/` at the start of a line or after a space in the editor SHALL open a menu of commands (heading 1 to 3, bullet list, numbered list, checklist, table, quote, code block, link, image, date, mention, in notes Link to… (a note, task or project, see `note-links`), and in task notes Make subtask) filtered by the letters typed after the slash. Arrow keys SHALL move, Enter SHALL apply the command and remove the typed `/` text, Escape SHALL close the menu and keep the text, and the menu SHALL close when no command matches. The menu SHALL be announced as a listbox and SHALL fit a 360 px screen.

#### Scenario: Insert a table by keyboard
- **WHEN** the user types `/tab` and presses Enter
- **THEN** a two-column, two-row table with a header row is inserted at the caret, the `/tab` text is gone and the caret is in the first header cell

#### Scenario: No match
- **WHEN** the user types `/zzz`
- **THEN** the menu is closed and the text `/zzz` stays in the note

#### Scenario: Date
- **WHEN** the user types `/date`, chooses Date and presses Enter
- **THEN** today's date in the user's date format is inserted as text

#### Scenario: Link to a note
- **WHEN** the user types `/link to` in a standalone note and presses Enter
- **THEN** the `/link to` text is gone and the picker of notes, tasks and projects is open at the caret

#### Scenario: Not in comments
- **WHEN** the user opens the `/` menu in the comment composer
- **THEN** it offers no Link to… entry

### Requirement: Tables
The editor SHALL insert and edit tables of inline-only cells, with a header row, at most 10 columns and 100 rows; Tab and Shift+Tab SHALL move between cells (adding a row at the end), and row and column commands (add before or after, delete, toggle header) SHALL be reachable from the cell's context menu and the slash menu. The editor SHALL refuse to exceed the limits rather than produce a document the projection cannot hold, and a table SHALL scroll inside its own box on narrow screens rather than widen the panel. Tables are part of the mergeable document and converge like every other node.

#### Scenario: Concurrent cell edits
- **WHEN** device A writes in cell (1,1) and device B writes in cell (2,2) of the same table while offline, then both sync
- **THEN** both cells hold their text on every device and the table has the same shape everywhere

#### Scenario: Column limit
- **WHEN** a table has 10 columns and the user chooses Add column after
- **THEN** nothing is added and the editor says the limit is 10 columns

#### Scenario: Narrow screen
- **WHEN** a note with a six-column table is opened at 360 px
- **THEN** the table scrolls sideways inside its box and the page does not scroll horizontally

### Requirement: Images from attachments
Dropping or pasting an image into the editor, or choosing Image from the slash menu, SHALL attach the file to the task through the attachments capability and insert an image node that names the attachment, as one undoable change; the editor SHALL show the image from the app's own authenticated attachment route, or from the bytes decrypted on the device for an encrypted account, a placeholder with the file name while the attachment is uploading or waiting, "Encrypted image" on a locked device, and "Removed image" when the attachment was removed. Images SHALL have an editable alternative text, SHALL be selectable and deletable from the keyboard, and SHALL never be loaded from an address outside the app's origin; an image address pasted from the web SHALL become a link.

#### Scenario: Paste a screenshot into a note
- **WHEN** the user pastes an image from the clipboard while the caret is in the notes
- **THEN** an attachment named with the date and `.png` is created and queued, the note shows the image at the caret, the projection contains `![…](attachment:<id>)`, and another device shows the image once the bytes are uploaded and it has synced

#### Scenario: Encrypted account
- **WHEN** an encrypted account embeds a photo and opens the note on another unlocked device
- **THEN** the device downloads the encrypted bytes, decrypts them and shows the image, and the server served only ciphertext

#### Scenario: Attachment removed
- **WHEN** the embedded attachment is removed from the task
- **THEN** the note shows "Removed image" in its place on every device and the user can delete the placeholder

#### Scenario: Web image stays a link
- **WHEN** the user pastes `https://example.org/photo.jpg`
- **THEN** the note keeps the bare address, which reads as a link, no image is loaded, and no request is made to example.org

### Requirement: Checklist items become subtasks
On a check-list line, or a selection holding check-list lines, in a task's notes the editor SHALL offer Make subtask (slash menu, context menu and a key combination registered in the shortcut registry); it SHALL create one subtask of the task per check-list line with the line's text as title, the task's project, and the line's checked state as completion. In a project's note and in a standalone note the same command, the same key and the same menus SHALL offer Make tasks: one task per check-list line, its line read with quick-add syntax (a date, a priority, labels), in the project of the note (a standalone note without a project: the Inbox of the note's workspace), with the line's checked state as completion. Either command SHALL replace each line with a paragraph holding a link to its task, and SHALL be one change that Undo reverts in one step, the tasks and the note together. Lines of the selection that are not check-list lines, and lines that already hold only a link to a task, SHALL be left as they are; one command SHALL turn at most 50 lines and say so when the selection holds more. The link SHALL show the task's current title and done state when the task is on the device, and the stored text otherwise, so the note's Linked references and the task's Linked references connect the two. The tasks and the note change SHALL be written as local operations in one batch, offline included, and SHALL converge like any task creation and note edit: a concurrent edit of the same note on another device merges with the replaced lines. Viewers of a shared project SHALL not be offered either command. The commands SHALL not be offered in comments.

#### Scenario: Make subtask offline
- **WHEN** the device is offline and the user chooses Make subtask on the line "Book hotel"
- **THEN** "Book hotel" appears as a subtask under the task at once, the line reads as a link to it, and both reach other devices on the next sync

#### Scenario: Undo
- **WHEN** the user presses Undo right after Make subtask
- **THEN** the subtask is gone and the checklist line is back with its text and state

#### Scenario: Subtask retitled
- **WHEN** the subtask is renamed on another device and this one syncs
- **THEN** the link in the note shows the new title without a write to the note

#### Scenario: Meeting note to tasks
- **WHEN** the user selects three lines of the standalone note "Planning meeting" in Work, "[ ] book room friday", "notes from Anna" and "[ ] send agenda p1", and presses Ctrl+Shift+Enter
- **THEN** two tasks are created in Work, "book room" due Friday and "send agenda" with priority 1, the two lines read as links to them, "notes from Anna" is unchanged, and the note's Linked references list nothing new while each task's Linked references list the note

#### Scenario: Several subtasks at once
- **WHEN** the user selects four check-list lines in the note of the task "Move house" and chooses Make subtask
- **THEN** four subtasks of "Move house" are created and Undo removes all four and restores the lines

#### Scenario: Concurrent edit
- **WHEN** the user makes tasks from two lines of a project note offline while another member adds a paragraph to the same note, and both sync
- **THEN** every device shows the two links and the new paragraph, and the two tasks exist once

#### Scenario: Viewer
- **WHEN** a viewer of a shared project selects check-list lines in its project note
- **THEN** neither Make tasks nor Make subtask is offered

#### Scenario: Too many lines
- **WHEN** the user selects 70 check-list lines and chooses Make tasks
- **THEN** the first 50 become tasks and the editor says 20 lines were left

### Requirement: Recognised issue links
A link in a note or comment whose address is a GitHub, GitLab, Jira or Linear issue, recognised on the device the way a task's origin is, SHALL render as an inline issue chip (`o/r#7`, `ENG-123`) that opens the issue in a new tab; recognition SHALL use the address alone and SHALL make no request. Every other link renders as a link.

#### Scenario: Issue chip
- **WHEN** a note contains `https://github.com/OpenTodoApp/OpenTodo/issues/198`
- **THEN** it renders as a chip reading `OpenTodoApp/OpenTodo#198`, no request leaves the device, and the projection keeps the plain address

### Requirement: Mentions in notes
A task's notes MAY mention project members as `@name`; the editor SHALL offer completion from the local membership cache, and the device SHALL write the mentioned account ids to an additive `note_mentions` list on the task in the same mutation as the note. The server SHALL keep only mentions of current members of the task's shared project (none on a personal task) and SHALL notify each account newly listed, naming the actor, the task and that the mention is in its notes; an account already listed SHALL NOT be notified again by later edits. Mentions converge like any other node of the document, and the id list converges by last-writer-wins.

#### Scenario: Mention in a note
- **WHEN** Alice types `@Bo` in the notes of a shared task, picks Bob and the note saves
- **THEN** `note_mentions` contains Bob's id, Bob receives an unread notification naming Alice and the task "in its notes" after his next sync, and the projection reads `@Bob`

#### Scenario: Edited note does not re-notify
- **WHEN** Alice fixes a typo in the same note later
- **THEN** Bob receives no new notification

#### Scenario: Non-member dropped
- **WHEN** a device submits `note_mentions` with an id that is not a member of the project
- **THEN** that id is dropped from the stored list, the note is kept, and nobody is notified for it

### Requirement: Editing toolbar on touch screens
On a coarse pointer, while the editor has focus, one row of formatting controls (bold, italic, link, bullet list, checklist, and a More menu with the remaining commands) SHALL be shown above the editor inside the panel's own scroller; it SHALL not be shown at rest on a coarse pointer, it SHALL be shown on a fine pointer only through the Formatting toggle (`Formatting toggle on computers`, and the comment composer's toggle), it SHALL never be a new chrome row of any page, and every control SHALL have an accessible name. The row SHALL be a toolbar named "Formatting" that is one Tab stop, moves between its controls with the arrow keys, Home and End, and returns focus to the editor on Escape.

#### Scenario: Phone editing
- **WHEN** the user taps into the notes on a phone
- **THEN** the toolbar row appears above the notes, tapping Bold applies bold to the selection, and leaving the notes hides the row

#### Scenario: Arrow keys in the row
- **WHEN** focus is on the row's Bold control and the user presses Right, then End
- **THEN** focus moves to Italic, then to the More menu, and Tab leaves the row in one step

### Requirement: Note push cadence
The note editor (task notes, project notes and every later note that uses it) SHALL save the document and its projection on the device after every pause in typing, as before, and SHALL send a saved document to the server 3 seconds after the last save while no further save happened, at once when the editor loses focus, is closed, or the app navigates away, when the page is hidden or unloaded, and at least every 60 seconds while the person keeps typing without such a pause. A sync exchange that runs for any other reason SHALL carry the pending document too. The device SHALL keep at most one pending document per note, the newest. Offline, saves SHALL stay on the device and SHALL be sent on the next successful exchange; convergence SHALL be unchanged, since every sent document is a full state that includes every earlier save of that device. The comment composer SHALL keep its behaviour: it sends a comment only when the person submits it.

#### Scenario: Typing with short pauses
- **WHEN** the user types in a note for 30 seconds with pauses of about one second
- **THEN** the note survives a reload at any moment, and no note document is sent until the user pauses for 3 seconds

#### Scenario: Pause sends the note
- **WHEN** the user stops typing in a note and does nothing for 3 seconds
- **THEN** one note document with the latest text is sent to the server

#### Scenario: Continuous typing
- **WHEN** the user types without a 3-second pause for two and a half minutes
- **THEN** the note document is sent at least twice during that time, the newest state each time

#### Scenario: Leaving the note
- **WHEN** the user types a sentence and at once closes the task, opens another one, or switches to another app
- **THEN** the document is sent at once, without waiting for the 3 seconds

#### Scenario: Another edit carries the note
- **WHEN** the user types in a note and, within a second, changes the task's due date
- **THEN** the exchange for the due date also carries the note's latest document

#### Scenario: Offline writing
- **WHEN** the device is offline and the user writes in a note for ten minutes, then reconnects
- **THEN** one document with the latest text is sent on the next exchange, and every device shows it after sync

#### Scenario: Comments unchanged
- **WHEN** the user types a comment and waits 3 seconds without sending
- **THEN** nothing is sent to the server and the draft stays on the device

### Requirement: Formatting toggle on computers
On a fine pointer, every note the user may edit (task notes on the task page and in the docked panel, project notes, and every later note that uses the same editor) SHALL show a Formatting toggle at the note's top end corner, visible while the pointer is over the note or focus is within it and always while pressed, in the Tab order just before the note's text. Activating it SHALL show the formatting row above the note, at rest as well as while the note has focus, inside the panel's or page's own scroller; activating it again SHALL hide the row. Whether the row is shown SHALL be remembered on the device for notes, separately from the comment composer, and SHALL be the same in every note on that device. The toggle SHALL be a button named "Formatting" whose pressed state is announced; buttons in the row SHALL keep the note's selection and return focus to the note. Read-only notes SHALL show no toggle. Nothing about the toggle is stored in the note or synced, so offline behaviour and convergence of notes are unchanged.

#### Scenario: Bold with the mouse
- **WHEN** the user on a computer hovers a task's note, activates the Formatting toggle, selects a word in the note and activates Bold in the row
- **THEN** the word is bold, the toggle is announced as pressed, and the row stays shown above the note

#### Scenario: Remembered on the device
- **WHEN** the user turns the row on in one task's note and later opens a project's note on the same computer
- **THEN** the project note shows the row with the toggle pressed, and another computer of the same account does not

#### Scenario: Keyboard only
- **WHEN** the user presses Shift+Tab from inside a note, presses Enter on the Formatting toggle, then Tab into the row and Right twice
- **THEN** the row is shown, focus moves to the toggle, then to the row's first control and then to Link, and Escape returns focus to the note with its selection

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens a task's note on a computer
- **THEN** no Formatting toggle is shown

#### Scenario: Phone unchanged
- **WHEN** the user taps into a note on a phone
- **THEN** no toggle is shown and the row appears while the note has focus, as before

### Requirement: Formatting button setting
Settings › General › Features SHALL have a Formatting button switch, on by default, stored as the synced additive preference `user_prefs.formatting_toggle` (`off` hides; empty or any other value shows, and is not rewritten). While it is off, the Formatting toggle SHALL not be shown in notes or in the comment composer on a fine pointer and the formatting row SHALL not be shown there, whatever the device remembered; keyboard shortcuts, Markdown input rules and the slash menu SHALL keep working, and touch screens SHALL keep their row. The preference SHALL be written offline and converge by last-writer-wins like every preference.

#### Scenario: Turned off on one device, everywhere
- **WHEN** the user turns the Formatting button off on a laptop and later opens a note on a desktop computer after sync
- **THEN** the desktop shows no Formatting toggle beside the note or in the composer

#### Scenario: Remembered row comes back
- **WHEN** the user had the row shown in notes, turns the switch off, and later turns it on again
- **THEN** the toggle is back, pressed, and the row is shown again

#### Scenario: Offline change
- **WHEN** the device is offline and the user turns the switch off
- **THEN** the toggle disappears at once, and the preference reaches the other devices on the next sync

### Requirement: Appended text merges into the document
Tasks and notes SHALL carry an additive field family `appends.<id>` whose non-empty values are Markdown text waiting to be added at the end of the note. A plain-text writer that only adds text (the CLI, MCP, the append routes) SHALL write one new key and SHALL NOT write `description` or `notes_doc`, so no existing text is replaced. Every device that holds the note SHALL, when it applies such a value and before any local write of the note, insert the text parsed as Markdown at the end of the visible body as a document insertion whose every block carries the append's id, and publish the document and projection with that key set to `""` in the same batch. A device SHALL NOT fold an append whose block is already in its merged document, and when a merge holds more than one block with the same append id, every device SHALL keep only the copy whose first block has the smallest document item id and delete the blocks of the others, so all devices converge on one copy. Until a device folds it, the REST API, the export, MCP and the CLI SHALL show the note as its projection followed by its pending appends in clock order. The server SHALL accept a non-empty value only for a key that has none yet, `""` from anyone who may write the entity, at most 100 pending appends per entity, and a projection plus pending appends of at most 64 KB counted in UTF-8 bytes. A fold that would make the document or its projection exceed its size limit SHALL NOT be done and the append stays pending. Offline devices fold appends they receive when they sync; an append made in the web app itself is a direct document edit. Clients that do not know the family SHALL ignore it.

#### Scenario: Append while a phone edits offline
- **WHEN** a script appends "- ship Friday" to a note while a phone, offline, adds a paragraph in the middle of the same note, and the phone syncs later
- **THEN** every device shows the phone's paragraph and "ship Friday" at the end, once

#### Scenario: Two devices fold at once
- **WHEN** two online devices both receive the same append and fold it before seeing each other's document
- **THEN** after they sync every device shows the appended text exactly once

#### Scenario: Readable before any device folds
- **WHEN** a script appends text to a task's note and no device has synced since
- **THEN** `GET /api/v1/tasks/{id}` and MCP `get_note` show the note's text followed by the appended text

#### Scenario: An append is written once
- **WHEN** a client sends a second non-empty value for an append id that already has one
- **THEN** the op is refused and the stored append is unchanged

#### Scenario: An append that would not fit
- **WHEN** a note's projection is 60 KB of non-Latin text and a script appends 10 KB more
- **THEN** the server refuses the append as too large and the note is unchanged

### Requirement: Plain-text replacement checks the version
A read of a task, project or note through the REST API SHALL return `body_version`, the greatest clock among its `description`, `notes_doc` and `appends` keys. A `PATCH` that writes `description` with `If-Match` SHALL be refused with 409 `body_changed`, carrying the current version and writing nothing, when the stored version differs, checked in the same transaction as the write. A `PATCH` without `If-Match` SHALL behave as before. A write of `description` without `notes_doc` through the REST API or MCP SHALL be refused with 409 `note_ahead` (MCP: tool error `note_ahead`), writing nothing, while the stored `notes_doc` is newer than the stored `description` (the document travelled without its projection), whether or not it carries `If-Match`; the error SHALL say to edit the note in the app or to append. Appends, writes that carry `notes_doc` and devices' sync are not affected. An accepted replacement SHALL become the document by the fold-back rule, on whichever device next opens the note, offline included, and all devices converge through the merge rules.

#### Scenario: Version matches
- **WHEN** the CLI reads a note and patches its `description` with `If-Match` set to the version it read, and nothing changed meanwhile
- **THEN** the write is accepted and the next device that opens the note shows the new text as formatted content

#### Scenario: Version is stale
- **WHEN** a device saved an edit to the note after the CLI read it and the CLI then patches with the old version
- **THEN** the response is 409 `body_changed` and the device's edit stays

#### Scenario: Unauthenticated patch
- **WHEN** a request without credentials patches a note's `description` with `If-Match`
- **THEN** the response is 401 `unauthorized` and nothing is written

#### Scenario: A note replacement refuses when the document has newer text
- **WHEN** a note's document was published without its projection and the CLI reads the note and patches its `description` with the version it read
- **THEN** the response is 409 `note_ahead`, nothing is written, and an append to the same note is still accepted

### Requirement: Outline of a note
A task note, project note or standalone note with 3 or more top-level headings SHALL show its outline: the headings of levels 1 to 3 in document order, indented by level, with the heading currently at the top of the reading area marked and announced as the current location. Choosing a heading SHALL scroll the note to it and, in a note the user may edit, put the caret at its start. When the note's column is at least 52 rem wide the outline SHALL be a column beside the note that stays in view while the note scrolls, inside the existing scroller and never as a scroll region of its own; on the page of a standalone or daily note that column SHALL be one short mark for each heading, longer for a higher level, whose names show while the pointer or the focus is on it and are always there for assistive technology; otherwise, and always in the docked task panel and in project notes, it SHALL be an **Outline** button in the note's top corner opening a menu of the headings. Notes with fewer than 3 headings SHALL show neither. The outline SHALL follow local and remote edits at once, SHALL work offline and on encrypted accounts from the local, decrypted document, and SHALL not be stored or synced, so offline behaviour and convergence of notes are unchanged.

#### Scenario: Jump to a section
- **WHEN** a standalone note on a 1440 px screen has the headings "Flights", "Hotels" and "Days" and the user chooses "Days" in the outline column
- **THEN** the note scrolls so that "Days" is at the top, the caret is at its start, and "Days" is marked as current

#### Scenario: Docked panel
- **WHEN** a task note in the docked panel has four headings
- **THEN** the note shows an Outline button, and its menu lists the four headings

#### Scenario: Short note
- **WHEN** a note has two headings
- **THEN** no outline column and no Outline button are shown

#### Scenario: Remote heading
- **WHEN** another device adds a heading "Budget" to a note open on this device with an outline, and this device syncs
- **THEN** "Budget" appears in the outline at its place without a reload

#### Scenario: Read-only
- **WHEN** a viewer of a shared project chooses a heading in a project note's outline
- **THEN** the note scrolls to the heading and focus moves to it, and the note stays read-only

#### Scenario: Marks beside a note's page
- **WHEN** the user points at the marks beside the note "Trip to Lisbon", which has four headings, on a 1440 px screen
- **THEN** the four headings are listed beside their marks, the current one marked, and they go when the pointer leaves

### Requirement: Outline from the keyboard
While a note with an outline has focus, `Ctrl+Shift+O` (`⌘+Shift+O` on a Mac) SHALL move focus to the outline column or open the outline menu; ↑ and ↓ SHALL move between headings, Home and End to the first and last, Enter SHALL go to the focused heading and Esc SHALL return focus to the note where it was. The shortcut SHALL be registered in the keyboard registry's editing section without a conflict and listed in the cheat sheet.

#### Scenario: Keyboard only
- **WHEN** the user presses `Ctrl+Shift+O` in a note with five headings, presses ↓ twice and Enter
- **THEN** the note scrolls to the third heading with the caret at its start

#### Scenario: Esc returns
- **WHEN** the user opens the outline with the keyboard and presses Esc
- **THEN** focus is back in the note at the same caret position

### Requirement: Markdown source mode
Every note the user may edit (task notes on the task page and in the docked panel, project notes and standalone notes) SHALL offer a Markdown source mode that shows the note's plain-text projection as editable monospace text in the note's place, reached with `Ctrl+Shift+M` (`⌘+Shift+M` on a Mac) while the note has focus, with a **Markdown** entry in the slash menu, and on a fine pointer with a **Markdown** button beside the Formatting toggle, revealed with it and announced with its pressed state. The same key or button SHALL return to rich text with the caret in the block that held it. The mode SHALL last until the note is closed and SHALL not be stored or synced. A read-only note SHALL show its source read-only. The shortcut SHALL be registered in the keyboard registry's editing section without a conflict.

#### Scenario: Open the source
- **WHEN** the user presses `Ctrl+Shift+M` in a note holding a heading "Plan" and a check list
- **THEN** the note shows `# Plan` and `- [ ] ` lines as plain text, and pressing `Ctrl+Shift+M` again shows the heading and the check list as rich text

#### Scenario: Fix a list
- **WHEN** in source mode the user changes `1. milk` to `- milk` and returns to rich text
- **THEN** the line is a bullet item, on every device after sync

#### Scenario: Viewer
- **WHEN** a viewer of a shared project switches a project note to its source
- **THEN** the source is shown and cannot be edited

#### Scenario: Not remembered
- **WHEN** the user closes a note in source mode and opens it again
- **THEN** it opens as rich text

### Requirement: Source edits apply block by block
Edits made in source mode SHALL be applied to the note's document at each local save pause and on leaving the mode by replacing, inserting or deleting only the top-level blocks whose text differs from the projection, so unchanged blocks keep their nodes (mentions, images from attachments, tables) and the projection is written in the same batch. Each application SHALL be an ordinary document edit: it SHALL apply locally and offline at once, survive a reload, and converge with concurrent edits from other devices under "Concurrent note edits converge without loss". Remote edits arriving while the source is shown SHALL update the source text in the blocks the user has not changed since the last pause without moving the caret or selection.

#### Scenario: Concurrent edit kept
- **WHEN** device A edits the second paragraph of a note in source mode while device B, online, adds a fourth paragraph, and device A returns to rich text
- **THEN** every device shows A's change to the second paragraph and B's fourth paragraph

#### Scenario: Untouched mention kept
- **WHEN** a task note holds a paragraph with a mention of Anna and the user changes only another paragraph in source mode
- **THEN** the mention is still a mention after leaving source mode

#### Scenario: Remote edit while typing
- **WHEN** the user types in the first paragraph in source mode and another device changes the last paragraph
- **THEN** the source shows the new last paragraph and the caret stays where the user was typing

#### Scenario: Offline
- **WHEN** the device is offline and the user edits a note in source mode and reloads
- **THEN** the edit is shown and is uploaded on the next successful sync

### Requirement: Checklist items become habits
While Habits is on, in a project note or a standalone note, **Make habits** (the slash menu and the context menu, next to Make tasks) on a check-list line or a selection SHALL create one habit per check-list line, at most 50 at once, reading the line with quick-add syntax: a calendar repeat rule in the line is kept, a line without one gets `every day`, and a completion-relative rule makes that line a plain task instead, named in the result. Each line SHALL become a link to its habit. Habits SHALL be created in the note's project, or with no project for a standalone note without one. One Undo SHALL take back the habits and the lines. It SHALL work offline and converge as the created tasks and the note edit do. While Habits is off or not decided, **Make habits** SHALL not be offered.

#### Scenario: A morning routine note
- **WHEN** the note "Morning routine" holds the check-list lines "Drink water", "Stretch every weekday" and "Journal" and the user chooses Make habits on all three
- **THEN** three habits exist with `every day`, `every weekday` and `every day`, each line links to its habit, and one Undo removes the habits and restores the lines

#### Scenario: A completion-relative line
- **WHEN** a selected line reads "Water the plants every 3 days after completion"
- **THEN** that line becomes a plain repeating task, and the result says it could not be a habit

#### Scenario: Offline
- **WHEN** the device is offline and the user makes two habits from a note
- **THEN** both exist at once and reach the other devices on the next sync

### Requirement: Bare addresses read as links
In the rich-text editor, an `http(s)` address in a note's text, outside code and outside a link, SHALL read as a link that Ctrl/Cmd-click opens in a new tab, by the same rule the read-only views use, while the note SHALL keep the address as typed. A pasted plain-text address SHALL stay text, and a pasted link whose text is its own address (a trailing slash aside) SHALL be kept as the bare address; a pasted link with other text SHALL stay a link.

#### Scenario: Typed address
- **WHEN** the user types `see https://example.com today` in a note
- **THEN** the address reads as a link that Ctrl/Cmd-click opens, and the note's Markdown is `see https://example.com today`

#### Scenario: Pasted link from another app
- **WHEN** the user pastes a link whose text is `https://example.com` and whose address is `https://example.com/`
- **THEN** the note holds the bare address `https://example.com` and shows it as a link

#### Scenario: Address in code
- **WHEN** a note has `https://example.com` inside inline code or a code block
- **THEN** it does not read as a link

### Requirement: Copying a code block
Every fenced code block SHALL have a Copy button in its top end corner, on every surface that shows one: rendered notes, comments, answers and public pages, and the rich-text editor where notes and comments are written. Activating it SHALL put the block's text on the clipboard as plain text, without the fence lines, with its own indentation and with no trailing newline, and SHALL announce that it was copied, or that it could not be copied when the browser refuses the clipboard. The button SHALL behave the same in the editor as in rendered text: activating it SHALL NOT move the caret or change the selection, and SHALL NOT write to the note. A note the reader may not edit SHALL also offer a **Copy note** action, reachable with the keyboard, that copies the note's Markdown. Nothing about either is stored or synced.

#### Scenario: Copy a command
- **WHEN** a note shows a code block containing `docker compose up -d` and the user activates its Copy button
- **THEN** the clipboard holds `docker compose up -d` and the button announces "Copied"

#### Scenario: Copy a command while editing the note
- **WHEN** the task page shows the notes in the editor, the caret is in the title's paragraph, and the user activates the Copy button of a code block in the notes
- **THEN** the clipboard holds the block's text without its fences or trailing newline, the button announces "Copied", and the caret is still in the paragraph it was in

#### Scenario: The editor and the rendered text agree
- **WHEN** the same fenced block is copied once in the editor and once in a comment that renders it
- **THEN** the clipboard holds the same text both times

#### Scenario: The block stays writable
- **WHEN** the caret is in a code block in the editor and the user types
- **THEN** the characters reach the block's text, as they do in any other block, and the block still shows its Copy button

#### Scenario: Indentation is kept
- **WHEN** a code block holds a Python snippet whose body lines are indented
- **THEN** the copied text keeps the indentation of every line

#### Scenario: A viewer copies
- **WHEN** a viewer of a shared project opens a note whose text holds a code block
- **THEN** the code block shows its Copy button and the viewer can copy it

#### Scenario: Copy a whole note from the keyboard
- **WHEN** a viewer of a shared project moves through the note's controls with the Tab key and activates **Copy note**
- **THEN** the clipboard holds the note's Markdown and the action announces that it was copied

#### Scenario: Clipboard refused
- **WHEN** the browser refuses both the Clipboard API and the fallback
- **THEN** the button announces that it could not copy, and the text stays on screen to select

### Requirement: A checklist becomes a bullet list again
Bullet list (the formatting row, the `/` menu and `Ctrl+Shift+8`) run with the caret or the selection in a checklist SHALL remove the checkbox of every item of that list, checked or not, and keep each item's text, its order and its nested lists. Outside a checklist it SHALL wrap the selection in a bullet list as before.

#### Scenario: Back to bullets
- **WHEN** a note holds the checklist "buy milk" (checked) and "bread", and the user taps Bullet list with the caret in "buy milk"
- **THEN** the note reads `- buy milk` and `- bread`

#### Scenario: A plain line
- **WHEN** the caret is in the paragraph "eggs" and the user taps Bullet list
- **THEN** the note reads `- eggs`

### Requirement: Indent and Outdent without a keyboard
The editor SHALL offer **Indent** and **Outdent** as commands in the formatting row's More menu and in the `/` menu, doing what Tab and Shift-Tab do in a list: Indent SHALL nest the line under the line above it, and Outdent SHALL move it one level out, out of the list from the top level. Indent SHALL be offered only on a list line with a line above it in the same list, and Outdent only on a list line.

#### Scenario: Nest and bring back
- **WHEN** the caret is in "paint", the second line of the bullet list "fence", "paint", and the user chooses Indent from More
- **THEN** the note reads `- fence` with `- paint` nested under it, and choosing Outdent brings it back to `- fence` and `- paint`

#### Scenario: Not offered where nothing would move
- **WHEN** the caret is in the first line of a list, or in a paragraph outside a list
- **THEN** Indent is not offered, and in the paragraph Outdent is not offered either

### Requirement: Links open by touch
On a touch screen, a tap on a link in the notes editor SHALL open the link instead of placing the caret: a web or mail address in a new tab (in the native apps, the system browser), and a link to a note, task or project in the app, as Ctrl or Cmd and a click does with a mouse. A tap SHALL be one finger that lifts within 500 ms and within 10 px of where it touched, on the same link. A finger that moves or stays down, two fingers, and mouse, pen and keyboard input SHALL keep the editor's other rules, and a tap on text that is not a link SHALL still start editing. Only addresses the editor renders as links SHALL open (http, https and mailto, and the app's `?note=`, `?task=` and `?project=` addresses).

#### Scenario: Tap a web link
- **WHEN** the user taps the link "the ferry" (https://example.com/ferry) in a task's notes on a phone
- **THEN** the address opens in a new tab, or in the phone's browser in the apps, and the notes are not put into editing

#### Scenario: Tap a link to a project
- **WHEN** the user taps a link to the project "Lisbon" in a task's notes on a phone
- **THEN** the project opens in the app

#### Scenario: Scroll over a link
- **WHEN** the user's finger lands on a link and moves 30 px before lifting
- **THEN** nothing opens and the editor handles the touch as before

#### Scenario: A mouse click
- **WHEN** the user clicks a link in the notes with a mouse, without Ctrl or Cmd
- **THEN** the caret is placed in the link and nothing opens

### Requirement: Markdown markers around the caret
While the editor has focus and the caret (or the start of the selection) is inside text with bold, italic, strikethrough, inline code or a link, the editor SHALL show that span's Markdown markers around it in a muted tone: `**` for bold, `_` for italic, `~~` for strikethrough, `` ` `` for inline code, and `[` before and `](address)` after a link. On a heading line holding the caret, the editor SHALL show its `#` markers in the margin at the line's start. The markers SHALL disappear when the caret leaves the span or the editor loses focus. At the start or end of a span the caret SHALL be inside it when text typed there takes that formatting and outside it otherwise, and the span's marker at the caret SHALL be drawn on the other side of the caret: `**word|**` while typing continues bold, `**word**|` while it is plain. The arrow key towards the end of the line (→, or ← in right-to-left text) at the end of a span that typing would continue SHALL step out of it, so that text typed next does not take that formatting, without moving the caret; where no such span ends at the caret the key SHALL move the caret as usual. They SHALL be drawn only: they SHALL NOT be part of the note's text, its plain-text projection, the clipboard or its sync, and the caret SHALL NOT stop inside them. A read-only note SHALL NOT show them.

#### Scenario: Caret enters bold text
- **WHEN** a note reads "take the **morning ferry**" and the user moves the caret into "morning"
- **THEN** a muted `**` shows before "morning" and after "ferry", and the text is still bold

#### Scenario: Caret leaves
- **WHEN** the caret moves from "morning" to the next word, outside the bold span
- **THEN** the markers are gone and the line reads "take the morning ferry" with "morning ferry" in bold

#### Scenario: Markers are not text
- **WHEN** the caret is inside a bold span and the user copies the paragraph, or another device syncs the note
- **THEN** the copied text and the synced note hold the paragraph as before, with no marker characters added

#### Scenario: Heading level
- **WHEN** the caret is on a level-two heading
- **THEN** `##` shows in the margin at the start of that line, and no other heading shows its markers

#### Scenario: Stepping out at the end of a line
- **WHEN** a note ends with the bold word "vet", the caret is after it showing `**vet|**`, and the user presses →
- **THEN** the caret stays at the end of the line, the markers read `**vet**|`, and the space and words typed next are plain

#### Scenario: Plain at the caret, marker before it
- **WHEN** the caret is at the end of a link, or at the end of bold text after Bold was turned off at the caret
- **THEN** the closing marker is drawn before the caret

### Requirement: Backspace undoes an input rule
Right after an input rule changed the text (a Markdown shortcut such as `- `, `## ` or `**bold**`, or a smart typography replacement), pressing Backspace SHALL undo that rule and leave the characters exactly as they were typed, with the caret after them. Any other key, or moving the caret, SHALL end this, and Backspace SHALL then delete as usual.

#### Scenario: A dash that was not a list
- **WHEN** the user types `- ` at the start of a line, the line becomes a bullet item, and the user presses Backspace
- **THEN** the line is a paragraph again holding `- ` with the caret after the space

#### Scenario: Bold that was meant as stars
- **WHEN** the user types `**note**`, it becomes bold "note", and the user presses Backspace
- **THEN** the line holds `**note**` as typed, without bold

### Requirement: Smart typography while typing
While typing outside code, the editor SHALL replace a straight double or single quote with the opening or closing curly quote of the app's language, an apostrophe inside a word with a typographic apostrophe, three dots with an ellipsis, and two hyphens between spaces with an em dash between spaces. No replacement SHALL happen inside a code block or inline code, in pasted text, or in text written by another device. Each replacement is an ordinary edit of the note: it is saved offline at once and converges like any other edit.

#### Scenario: Quotes in English
- **WHEN** the app's language is English and the user types `"Hello," she said`
- **THEN** the text reads “Hello,” she said

#### Scenario: Quotes in German
- **WHEN** the app's language is German and the user types `"Hallo"`
- **THEN** the text reads „Hallo“

#### Scenario: Not in code
- **WHEN** the user types `"x" -- ...` inside inline code or a code block
- **THEN** the characters stay exactly as typed

#### Scenario: Flags stay flags
- **WHEN** the user types `run --force` in a paragraph
- **THEN** the text keeps both hyphens, because they are not between spaces

### Requirement: Plain paste
Pressing Cmd+Shift+V (Ctrl+Shift+V on other systems) in the editor SHALL paste the clipboard's plain text without reading it as Markdown or keeping its formatting: each line of the text becomes a line of the note, and Markdown characters stay as characters. An ordinary paste SHALL keep reading plain text as Markdown as it does today.

#### Scenario: Paste Markdown as text
- **WHEN** the clipboard holds `# Title` and `- item` on two lines and the user presses Cmd/Ctrl+Shift+V in a paragraph
- **THEN** the note holds the two lines as typed, `# Title` and `- item`, with no heading and no list

### Requirement: Highlighted code blocks
A code block whose language is one the app knows SHALL colour its text by kind (keywords, strings, comments, and numbers, names and types) from four theme tokens that hold their contrast in light, dark and high-contrast themes. A block with no language or an unknown one SHALL stay one colour. The grammar for a language SHALL load from the app's own server only when a note shows a block in that language, and typing in a block SHALL never wait for it. The colours SHALL be drawn only: the block's text, its copy and its sync are unchanged.

#### Scenario: A shell command
- **WHEN** a note holds a code block with the language `bash` containing `echo "hi" # greet`
- **THEN** `echo`, the string and the comment show in three different token colours

#### Scenario: Unknown language
- **WHEN** a code block has the language `klingon`
- **THEN** its text shows in one colour and can be edited and copied as usual

### Requirement: Dropping and placing the caret between blocks
While an image, a block or text is dragged over the editor, a line in the accent colour SHALL show where it will be dropped. With the keyboard or a click, the caret SHALL be able to rest before or after a table, an image or a code block where there is no text line, shown as a short horizontal caret, and typing there SHALL start a new paragraph in that place.

#### Scenario: Caret above a table
- **WHEN** a note starts with a table and the user presses the up arrow from its first cell
- **THEN** a horizontal caret shows above the table, and typing a letter starts a paragraph above it

### Requirement: Readable note typography
Text in the editor SHALL follow one set of typographic rules wherever the editor appears: headings with more space above than below and balanced line breaks, list bullets and numbers in the muted tone, quotes with a rule at the start edge in the default text tone, inline code on the sunken fill at a smaller size, links in the accent colour with an underline set below the letters, an accent caret and selections on the accent's soft fill. On a note's own page the body SHALL be larger than in the task panel, with lines kept to a reading width of about 70 characters, and long words SHALL break with hyphens in the app's language. The rules SHALL hold in light, dark and high-contrast themes and in right-to-left languages.

#### Scenario: A long note on its page
- **WHEN** the user opens a standalone note on its own page on a computer
- **THEN** its body text is larger than the same note's text in the task panel, and no line is wider than the reading width

#### Scenario: Right to left
- **WHEN** the app's language is Arabic and a note holds a quote
- **THEN** the quote's rule is on the right, the start edge of the line

### Requirement: Task lines
A paragraph whose only content is a link to a task SHALL read as a task line, in the editor and in rendered Markdown: the task's circle at the line's start in place of the link's icon, then the task's current title. Activating the circle SHALL complete the task, or reopen it when done, with the same feedback and Undo as ticking the task's row, and SHALL not move the caret. The line SHALL read the task's done state live, so completing the task anywhere ticks the line. The circle SHALL be a button named "Complete {title}" or "Reopen {title}" with its pressed state, a 44 px target on touch. Any other content in the paragraph SHALL make it an ordinary line with a link. A link to a habit SHALL keep its own mark and no circle.

#### Scenario: Tick from the note
- **WHEN** the user clicks the circle of the line "Send agenda" in a meeting note
- **THEN** the task "Send agenda" is completed, the line reads done, and Undo reopens it

#### Scenario: Tick from the Stream
- **WHEN** the user clicks the circle of a task line in a Stream entry
- **THEN** the task is completed and the note does not open

#### Scenario: Completed elsewhere
- **WHEN** "Send agenda" is completed from Today on another device and this one syncs
- **THEN** the line in the note reads done without a write to the note

#### Scenario: Typing beside the link
- **WHEN** the user types "by Friday" after the link on a task line
- **THEN** the line shows the link with its icon and no circle

### Requirement: Links open by a click outside writing
With a mouse or a pen, a plain click (the main button, no modifier key) on a link in the notes editor while the editor does not have focus SHALL open the link as a tap does on a touch screen: a web or mail address in a new tab (in the native apps, the system browser), and a link to a note, task or project in the app. The press SHALL neither focus the editor nor place the caret. While the editor has focus, a plain click SHALL place the caret and Ctrl or Cmd and a click SHALL open the link, as before. Clicks on text that is not a link SHALL still start editing. It reads the page only, so it works offline.

#### Scenario: Click a link in a task's notes
- **WHEN** the user is not writing in a task's notes and clicks the link "the ferry" (https://example.com/ferry)
- **THEN** the address opens in a new tab and the notes are not put into editing

#### Scenario: Click while writing
- **WHEN** the caret is in the task's notes and the user clicks the same link
- **THEN** the caret moves into the link's text and nothing opens

### Requirement: The formatting row stays in view
While the formatting row is shown (on a coarse pointer while the editor has focus, or through the Formatting toggle), it SHALL stay in view while a long note scrolls: at the top of the panel's or page's own scroller, just under the page's sticky header, on the scroller's background, with the note's corner buttons beside it, until the note's end scrolls past. It SHALL not become a chrome row of the page nor add a scroll region. A line of the note that wraps SHALL start at the text's edge, in a list item too. Nothing is stored, so offline behaviour and convergence are unchanged.

#### Scenario: Formatting halfway down a long note
- **WHEN** the user on a phone writes in a note longer than the screen and scrolls to its middle
- **THEN** the formatting row is under the page's header, and tapping Bold applies bold to the selection

#### Scenario: Past the note's end
- **WHEN** the user scrolls on to the note's Project and Labels
- **THEN** the row has left with the note's end and no longer covers anything

#### Scenario: A wrapped bullet
- **WHEN** a bullet's text wraps onto a second line
- **THEN** the second line starts exactly under the first line's first letter

### Requirement: Formulas and diagrams are drawn

A fenced code block whose language is `math`, `latex` or `tex` SHALL be drawn as a display formula, and one whose language is `mermaid` SHALL be drawn as a diagram, wherever notes Markdown is rendered (a note, a task's notes, a comment, a public note page). There the drawing SHALL replace the source, and the block's Copy control SHALL copy the source.

#### Scenario: A formula in a note
- **WHEN** a note contains a fenced block with language `math` and the text `a^2 + b^2 = c^2`
- **THEN** the note shows the formula drawn, and Copy on the block copies `a^2 + b^2 = c^2`

#### Scenario: A diagram on a public note page
- **WHEN** a published note contains a `mermaid` block `flowchart LR; Measure --> Fit`
- **THEN** the page shows two boxes joined by an arrow

### Requirement: Formulas and diagrams while writing

In the editor the source of a formula or diagram block SHALL stay editable and the drawing SHALL be shown under it, redrawn after typing pauses. The slash menu SHALL offer **Formula** and **Diagram**, each inserting such a block with a short example.

#### Scenario: A diagram while writing
- **WHEN** the user types a `mermaid` block `flowchart LR; Measure --> Order --> Fit` in the editor and pauses
- **THEN** a diagram with three boxes joined by arrows shows under the source, and the source can still be edited

#### Scenario: Slash command
- **WHEN** the user picks Diagram from the slash menu
- **THEN** a `mermaid` block with a short example is inserted and its diagram is drawn

### Requirement: A formula or diagram that cannot be drawn

A source that cannot be drawn SHALL show one line saying the formula or diagram could not be drawn, with the source visible.

#### Scenario: Broken formula
- **WHEN** a `math` block holds `\frac{1}{`
- **THEN** the block shows "Could not draw this formula" and its source

### Requirement: Drawing stays on the device

The stored text SHALL be the fenced block as written, so sync, offline editing, convergence, exports and other Markdown readers are unchanged. Drawing SHALL happen on the device, SHALL make no network request, and its code SHALL load only when a block needs it.

#### Scenario: Offline
- **WHEN** the device is offline and the drawing code is in the app's cache
- **THEN** formulas and diagrams draw as they do online, and edits to their source sync later like any note text

#### Scenario: First load
- **WHEN** the app starts on a screen with no formula or diagram
- **THEN** neither drawing library is loaded

### Requirement: Callouts

A quote whose first line starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` (any letter case) SHALL be drawn as a callout of that kind, with the kind's icon and name and the marker hidden, wherever notes Markdown is rendered. The stored text SHALL stay the Markdown as written.

#### Scenario: A warning in a note
- **WHEN** a note contains `> [!WARNING]` followed by `> The fitters come on Tuesday.`
- **THEN** the note shows a Warning callout with that sentence, and the API returns the same two lines

#### Scenario: An ordinary quote
- **WHEN** a quote does not start with a marker
- **THEN** it is drawn as a quote

### Requirement: Callouts while writing

In the editor a quote that starts with a marker SHALL be drawn as a callout while the user writes, the marker shown as the kind's name except while the caret is inside it. The slash menu SHALL offer **Callout**, **Tip** and **Warning**, each turning the current line into a callout of that kind.

#### Scenario: Slash command
- **WHEN** the user picks Tip from the slash menu on the line `Measure twice`
- **THEN** the line becomes a Tip callout and the note saves `> [!TIP]` and `> Measure twice` on two lines

### Requirement: Drawn markup holds nothing active

The markup of a drawn formula or diagram SHALL pass through a sanitizer independent of the drawing library before it is shown, and SHALL keep no script, event handler, link, frame, form or outside resource. A diagram's own settings line SHALL NOT change its styles, theme or label markup.

#### Scenario: A diagram library lets something through
- **WHEN** the diagram library returns markup with a `javascript:` link, an event handler, an image or a script
- **THEN** the drawing is shown without them

#### Scenario: A diagram sets its own CSS
- **WHEN** a `mermaid` block starts with an `%%{init}%%` line that sets `themeCSS` or turns on HTML labels
- **THEN** the diagram is drawn with the app's own styles and plain labels

#### Scenario: A diagram style points outside
- **WHEN** a `mermaid` block styles a shape with `url(/somewhere)`
- **THEN** the drawing loads nothing, and references inside the drawing such as arrowheads stay

#### Scenario: A formula keeps its MathML
- **WHEN** a formula is drawn
- **THEN** its MathML for screen readers is kept

### Requirement: Out of a heading without a keyboard
Heading 1, 2 or 3 chosen from the editor's menus on a heading of that level SHALL make the line normal text, and on any other line a heading of that level. The menus SHALL offer **Normal text**, as `Ctrl+Alt+0` does, only while the caret's line is a heading or a code block. It is an ordinary note edit: applied offline at once, converging like any block change.

#### Scenario: A second tap takes the heading off
- **WHEN** the caret is in the line "Groceries", and the user chooses Heading 1 twice
- **THEN** the note reads `# Groceries` after the first and `Groceries` after the second

#### Scenario: Normal text
- **WHEN** the caret is in the heading "Groceries" and the user opens More in the formatting row
- **THEN** Normal text is offered, and choosing it leaves the line `Groceries`

#### Scenario: Not offered on normal text
- **WHEN** the caret is in a paragraph
- **THEN** Normal text is not offered

### Requirement: Formatting the last word of a line from the row
When Bold or Italic in the formatting row applies its formatting to a selection that ends at the end of its line, the editor SHALL place the caret at the end of the selection, outside the formatting just applied, so that text typed next is plain. A selection that ends anywhere else SHALL stay selected as before. Only the caret and the formatting of what is typed next change: the note's text, its sync and offline behaviour are unchanged.

#### Scenario: Bold on the last word on a phone
- **WHEN** a task's note reads "call vet", the user double-taps "vet" and taps Bold in the row, then types " now"
- **THEN** the note reads "call **vet** now", with "now" plain

#### Scenario: A word in the middle of a line
- **WHEN** the user selects "vet" in "call vet now" and taps Bold in the row
- **THEN** "vet" is bold and stays selected

### Requirement: The formatting row shows what is on
The formatting row's Bold, Italic, Link, Bullet list and Checklist controls SHALL show as pressed, and SHALL report it to assistive technology (`aria-pressed`), while their formatting applies at the selection: a mark when every selected character carries it, or, with nothing selected, when it is stored at the caret or carried by the text there; Bullet list when the caret's nearest list item is a bullet list's item without a checkbox, Checklist when it has one. The row SHALL read this again after every change of the editor, including a moved caret.

#### Scenario: The caret in bold text
- **WHEN** the row is shown and the caret moves from plain text into bold text
- **THEN** Bold shows as pressed, and no longer does when the caret moves back

#### Scenario: A checklist
- **WHEN** the caret is in an item with a checkbox
- **THEN** Checklist shows as pressed and Bullet list does not

### Requirement: An image's width in a note
An image in a note SHALL have a width: Full width (the default, as before), Medium or Small, a share of the text column that never passes its edges. While the image is selected in an editable note, a control beside its description SHALL set it. The width SHALL be an attribute of the image in the shared document, absent for Full width, so older clients keep it untouched; in Markdown it SHALL be the link title, `![alt](attachment:<id> "small")` or `"medium"`, and every reader of embedded attachments SHALL accept that form.

#### Scenario: Make a picture small
- **WHEN** the person selects a picture in a note and chooses Small
- **THEN** the picture takes about two fifths of the column, and the note's Markdown reads `![…](attachment:<id> "small")` on every device

#### Scenario: Full width writes nothing new
- **WHEN** a picture is set back to Full width
- **THEN** its width attribute is removed and its Markdown has no title
