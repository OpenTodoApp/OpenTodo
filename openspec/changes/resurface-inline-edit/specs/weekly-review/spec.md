## ADDED Requirements

### Requirement: Edit notes during review

The Notes step SHALL offer the Resurface in-place note editor. Opening and closing the editor SHALL keep the review on the Notes step at the same note. While the current queue is mounted, the review's Notes count and done status SHALL reflect its remaining notes, including an edited note awaiting a decision. Review navigation shortcuts SHALL NOT advance the review while editing.

#### Scenario: Continue the review after an edit
- **WHEN** a person opens the Notes step with two due notes, edits the first and closes the editor
- **THEN** the step still shows two notes left, the first note is still shown with its changes and the Notes step remains current
- **WHEN** the person keeps that note
- **THEN** the second note shows and the count is one

#### Scenario: Read a long note during the review
- **WHEN** a note is too long to fit in the Notes step
- **THEN** its body scrolls independently of the title, decision controls and Back and Next footer, in both reading and editing modes
- **WHEN** the person advances to the next note
- **THEN** the new note starts at the top and a short note does not fill the available height
