## ADDED Requirements

### Requirement: Notes on detailed rows
A list row in the Detailed layout whose task has notes SHALL show, between its title and its details line, the first two lines of the notes as plain text, as a board card does (OpenSpec `sections-and-boards` "Notes preview on cards"): at the metadata size in the muted tone, with formatting removed, read from the notes as the device has them after any decryption, and nothing for notes the device cannot decrypt. A completed task's row SHALL show its notes too. A row that shows its notes SHALL leave out the notes marker beside its title. "Show on rows" SHALL offer **Notes** as a property, shown by default, stored with the list's other hidden properties; with Notes off the list's rows SHALL show no notes and keep the marker. One-line rows, phone rows and board cards SHALL be unchanged. It is display only: it writes nothing, shows offline from the device's rows at once, and follows the notes as they sync and converge.

#### Scenario: Notes under a detailed row
- **WHEN** Detailed is on and a project lists the completed task "12/2025" with the notes "**100** für 1 Woche"
- **THEN** its row shows "12/2025", then "100 für 1 Woche" in the muted tone, then its details line, and no notes marker beside the title

#### Scenario: Notes turned off
- **WHEN** the user turns off Notes under Show on rows in the project's Display options
- **THEN** the project's detailed rows show no notes and show the notes marker again, on every device after sync

#### Scenario: One-line rows
- **WHEN** a list uses One line
- **THEN** its rows show the notes marker only, as before

#### Scenario: Edited offline
- **WHEN** the device is offline and the user changes a task's notes
- **THEN** its detailed row shows the new notes at once, and other devices show them after the next sync
