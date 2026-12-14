## ADDED Requirements

### Requirement: Change when a task was completed
A completed task's facts SHALL show when it was completed, in the viewer's clock and date format: in the task panel as the last part of the When line ("completed Tue 12 Oct, 14:05"), on the task page and the phone's task page as a **Completed** fact. Activating it SHALL open its editor with a **Day** and a **Time** field holding the completion. Leaving a field or pressing Enter with another day or minute SHALL write the task's `completed_at` as one operation, locally first and offline included, and as one step of undo history; `completed_by` SHALL stay as it was. A day and time after the present SHALL be refused with "Choose a moment that has passed." and write nothing; Escape SHALL discard the draft. The change SHALL converge like any task field (last writer wins) and SHALL NOT move a recurring series. An open task SHALL show no completion fact, and a viewer of a shared project SHALL read it as text.

#### Scenario: Move a completion back a day
- **WHEN** the user opens a task completed on 12 October at 14:05, activates "completed Tue 12 Oct, 14:05", sets the Day to 10 October and presses Enter
- **THEN** the editor closes, the task's completion is 10 October at 14:05 on every device after sync, the person who completed it is unchanged, and Undo puts it back to 12 October

#### Scenario: A time still to come
- **WHEN** the user sets the Day of a completion to a date after today and presses Enter
- **THEN** "Choose a moment that has passed." is shown and nothing is written

#### Scenario: Open task
- **WHEN** the user opens a task that is not completed
- **THEN** its facts show no completion
