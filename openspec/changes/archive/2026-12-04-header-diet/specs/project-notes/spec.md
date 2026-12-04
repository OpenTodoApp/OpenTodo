## MODIFIED Requirements

### Requirement: Note shown at the top of the project
The project view SHALL show the note, rendered from the document, directly under the project header and above the tasks, in both the list and the board layout. A note longer than a few lines SHALL be folded with a control to show it in full; the folded state SHALL be a per-device preference that is not synced. A project without a note SHALL draw no note area at all: a user who may edit it SHALL find "Add a note" in the project menu at every width, and Shift+P SHALL still open the editor; a viewer SHALL see neither.

#### Scenario: Board shows the note too
- **WHEN** a project with a note is switched to the board layout
- **THEN** the note stays visible above the columns, unchanged

#### Scenario: Long note folds per device
- **WHEN** a note has twenty lines and the user folds it on a laptop
- **THEN** the laptop shows the first lines with a "Show more" control, and the user's phone still shows the note as it was

#### Scenario: Empty note for a viewer
- **WHEN** a viewer of a shared project opens a project without a note
- **THEN** no note area and no "Add a note" control are shown

#### Scenario: Empty note for an editor
- **WHEN** the owner opens a project without a note on a 1280 px screen
- **THEN** nothing sits between the quick add and the first section, the project menu lists "Add a note", and choosing it opens the editor in place
