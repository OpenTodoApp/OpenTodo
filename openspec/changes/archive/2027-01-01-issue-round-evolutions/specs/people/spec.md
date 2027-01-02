## ADDED Requirements

### Requirement: Linking a task that exists to someone
On a person's page, the line that adds a task to a group SHALL also offer, once two letters are typed, up to five open tasks whose title or notes hold every typed word and that are not on the page yet; choosing one SHALL link that task to the person in that group, as the task's own menu does, and create nothing. On an open task, while People is on and nobody is linked to it, **Add** SHALL offer **With**, which opens the With line's people picker.

#### Scenario: Link an existing task from the person's page
- **WHEN** the person opens Add → To do on Marco's page and types "summer" while a task "Book the summer house" is open
- **THEN** the line offers to link it, and choosing it links the task to Marco without adding a task

#### Scenario: With from Add
- **WHEN** a task is linked to nobody and the person chooses Add → With
- **THEN** the people picker opens, and the chosen person shows on the task's With line
