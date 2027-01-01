## MODIFIED Requirements

### Requirement: Resurface decisions
For the note shown, Resurface SHALL offer Keep, Make task, Shelve and Delete. Keep SHALL bring the note back after 3 days the first time, then after 7, 30 and 90 days, and 90 days from then on. Make task SHALL make a task from the note as the note's Make task does, keep the note and bring it back as Keep does. Shelve SHALL shelve the note. Delete, also on the Delete and Backspace keys, SHALL move the note to the Trash as the note's own Delete does. Each decision SHALL be one Undo entry that also puts the note back in today's queue, and the next note SHALL follow.

#### Scenario: Keep
- **WHEN** the person keeps a note for the first time
- **THEN** the next note shows, the notice reads "Back in 3 days" with Undo, and the note is due again in three days

#### Scenario: Undo a shelve
- **WHEN** the person shelves a note in Resurface and presses Undo
- **THEN** the note is on the page again and Resurface offers it again today

#### Scenario: Delete
- **WHEN** the person presses Delete on a note in Resurface
- **THEN** the next note shows, the notice reads "Moved to Trash" with Undo, and the note is in the Trash
