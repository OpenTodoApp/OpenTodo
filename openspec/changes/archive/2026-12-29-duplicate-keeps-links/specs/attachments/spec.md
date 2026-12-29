## ADDED Requirements

### Requirement: Duplicating a task keeps its links
Duplicating a task (its Duplicate action, Shift+D or the row menu) SHALL give the copy and each copied subtask the live link attachments of the task they copy, with the same address and name, in the order they were added, written in the same undoable change as the copy, offline too. File attachments and attachments of comments SHALL NOT be copied: their bytes stay with the original. The links SHALL converge as any new attachment does.

#### Scenario: A workflow with links
- **WHEN** "Month end" has the link "Sheet" and its subtask "Invoices" has a link to a folder, and the user duplicates "Month end"
- **THEN** the copy has "Sheet" and the copy of "Invoices" has the folder link, and Undo removes the copies with their links

#### Scenario: A file stays behind
- **WHEN** the task also has an uploaded PDF and the user duplicates it
- **THEN** the copy has the links and no PDF
