## ADDED Requirements

### Requirement: A task shows its people
While People is on, a task linked to people SHALL show them: its row SHALL name the first linked person (their face and name, then "+n" for the rest) in its metadata, after the assignee, and the open task SHALL have a **With** line listing each linked person with their face, each opening their page; the line SHALL offer to link someone else and to take a person off, as the menu's Person item does, in one step of Undo. A person who is archived, deleted, has died or whom the device cannot read SHALL not be shown. Links stay personal: members of a shared project SHALL never see them. It SHALL work offline and under end-to-end encryption, since it reads only the device's own data.

#### Scenario: Added from a person's page
- **WHEN** the user adds "Return the drill" with + on Marta's page and opens the Inbox
- **THEN** the row of "Return the drill" shows Marta's face and name, and its With line opens Marta's page

#### Scenario: A shared project
- **WHEN** Ada links a task of a project shared with Ben to Marta
- **THEN** Ada sees Marta on the task, and Ben sees nothing of her

#### Scenario: People off
- **WHEN** the People space is off
- **THEN** no row and no task shows a person
