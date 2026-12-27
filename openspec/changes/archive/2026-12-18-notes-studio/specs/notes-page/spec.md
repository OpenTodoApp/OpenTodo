## ADDED Requirements

### Requirement: Insert bar

An editable standalone note SHALL show an Insert bar above its text with Heading, Checklist, Callout, Formula, Diagram, Table, Note, Image and Recording, each running the editor command of that name at the caret, and More, which SHALL list every command available at the caret. The bar SHALL NOT show in a read-only note or in Markdown mode.

#### Scenario: A formula from the bar
- **WHEN** the user places the caret in a note and chooses Formula in the Insert bar
- **THEN** a formula block is inserted there, as the "/" command Formula does

#### Scenario: Every block from More
- **WHEN** the user chooses More
- **THEN** a dialog lists the blocks available at the caret, among them Quote, Code block and Date

### Requirement: Note details

A standalone note SHALL offer Details: on a computer a panel beside the note, on a phone a sheet. Details SHALL have the tabs Outline (the note's headings; choosing one scrolls to it), Links (the items the note links to and the items that link to it), Versions (the versions of the note's text; choosing one opens it in the versions dialog) and Info (words, tasks made from the note, when it was created and last changed). The device SHALL remember whether the panel is shown.

#### Scenario: Who links here
- **WHEN** the note "Thursday 18 December" links to "Kitchen planning call" and the user opens Links in the details of "Kitchen planning call"
- **THEN** "Thursday 18 December" is listed

### Requirement: Journal month in the Notes space

The sidebar's Notes space SHALL show the current month with a mark on each day that has a daily note; choosing a day SHALL open that day's note. The month SHALL NOT show while the sidebar is collapsed.

#### Scenario: Back to a day
- **WHEN** the user chooses 15 in the month and 15 December has a daily note
- **THEN** the daily note of 15 December opens
