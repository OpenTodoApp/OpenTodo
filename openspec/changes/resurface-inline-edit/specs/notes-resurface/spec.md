## ADDED Requirements

### Requirement: Edit a resurfaced note in place

Activating a writable note's title or text (or pressing Enter on its card) SHALL open the ordinary title and rich-text editors in the card without navigating. Clicking or tapping outside the title and body editor, or pressing Escape, SHALL return to the rendered note; using the editor’s controls, including its overlays, SHALL NOT dismiss it. The full note SHALL remain reachable through an accessible Open note external-link icon at the end of the title row, in both modes. The title, note body, metadata and decisions SHALL share the same inline-start alignment. Focusing the title or body SHALL preserve the text size, insets, line wrapping and block spacing, with editing tools outside the text flow. Markdown syntax can be viewed via the source control; inline syntax markers SHALL NOT move the text. Viewers SHALL not get editable fields. The editor SHALL save through the existing note operations, including offline, with title last-writer-wins and the existing rich-text merge across devices. The current queue SHALL retain its order and current note if an edit changes its due status; an edit alone SHALL NOT record a Resurface decision. Decision keys and swipe gestures SHALL NOT act while the editor is open; the person closes it before deciding.

#### Scenario: Quick correction
- **WHEN** the person activates a due note, corrects its title or text, and closes the editor
- **THEN** the same note shows the saved change on the same screen, Keep, Make task and Shelve are available, and no decision has been recorded

#### Scenario: A note that is no longer due after an edit
- **WHEN** a note without a Resurface record is edited today in the queue
- **THEN** the note stays in the current queue until the person decides it or leaves the queue

#### Scenario: Shared read-only note
- **WHEN** a viewer activates a note from a shared project
- **THEN** no editable title or body is offered

#### Scenario: Editing offline
- **WHEN** the person updates a note without a connection
- **THEN** the same title and document operations as the Notes page are stored locally and sync and merge when the connection returns

### Requirement: Keep note decisions in reach

The queue SHALL constrain a long note's body to the available vertical space and scroll the body independently in reading and editing modes. The note title, Open note and decision controls SHALL stay outside that scroller. Short notes SHALL retain their natural height. Activating or dismissing editing without changing content SHALL keep the decision row and review footer stationary; hidden editor controls and empty status elements SHALL NOT add space below the text. On viewports too short for the controls and a useful body, the page SHALL scroll instead.

#### Scenario: Read and edit a long note
- **WHEN** a note exceeds the room available in the queue
- **THEN** the person can scroll its body while its title and decision controls remain in place
- **WHEN** the person activates the editor
- **THEN** the body remains bounded and the same decision controls remain visible

#### Scenario: Continue editing a passage
- **WHEN** the person clicks a visible passage in a scrolled note
- **THEN** the editor keeps that passage in view and focuses the clicked position without changing the text layout
