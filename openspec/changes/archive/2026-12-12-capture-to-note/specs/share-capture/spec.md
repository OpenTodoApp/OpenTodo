## ADDED Requirements

### Requirement: Capture as a note
The capture screen SHALL offer Task or Note, Task by default, remembering the last choice on the device. As a Note it SHALL show a title field prefilled with the shared title, the description prefilled as for a task, and the project picker; saving SHALL create a standalone note with that title, the description as its text and the picked project, as one undoable step, without fetching the shared page. A share that carries files SHALL offer Task only.

#### Scenario: Save a link as a note
- **WHEN** the capture screen opens with title `Oak shelves`, text `the one with brackets` and url `https://example.org/shelves`, the user picks Note and saves
- **THEN** a note titled "Oak shelves" exists whose text is "the one with brackets" followed by the URL, and no task was created

#### Scenario: Files stay a task
- **WHEN** a photo is shared
- **THEN** the capture screen offers no Note choice
