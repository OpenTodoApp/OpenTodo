## ADDED Requirements

### Requirement: Note origin opens from the task
The origin part of a task whose origin is a `note`, in the task panel and on the phone's task page, SHALL open that note in the app, as the task row's note icon does: the note when it is on the device and not in the Trash, otherwise the message "This note is no longer here." It SHALL open no editor, needs no connection and changes nothing that syncs.

#### Scenario: Note origin opens the note
- **WHEN** the user activates the origin part of a task made from the note "Kitchen plan"
- **THEN** the note "Kitchen plan" opens in the app and no editor opens

#### Scenario: Note gone
- **WHEN** the user activates the origin part of a task whose note is in the Trash
- **THEN** the app says "This note is no longer here." and stays where it was
