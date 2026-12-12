## ADDED Requirements

### Requirement: Shelving a note
A standalone note SHALL have a synced `shelved_at`: the instant it was shelved, null when it is not. Shelve SHALL set it to now and Unshelve SHALL set it to null, each in one batch with one Undo, offline too. Both SHALL be offered in the note's menu (List rows, Stream entries, the open note), in the bulk Actions for ticked notes (Unshelve when every ticked note is shelved), and on `e` for the focused note or the ticked notes, and SHALL be offered to no viewer. The open note of a shelved note SHALL say "Shelved" beside its title. Shelving SHALL change nothing else about the note.

#### Scenario: Shelve and Undo
- **WHEN** the user presses `e` on the focused note "Trip to Lyon"
- **THEN** the note's `shelved_at` is set, it leaves the list, and Undo brings it back

#### Scenario: Unshelve
- **WHEN** the user chooses Unshelve in the menu of a shelved note found by search
- **THEN** its `shelved_at` is null and it is back in the List and the Stream

#### Scenario: Several at once
- **WHEN** the user ticks three notes and presses `e`
- **THEN** all three are shelved in one batch, and one Undo brings all three back

#### Scenario: Viewer
- **WHEN** a viewer opens a note of a shared project
- **THEN** neither the menu nor `e` offers Shelve
