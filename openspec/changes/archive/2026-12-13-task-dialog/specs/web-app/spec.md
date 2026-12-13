## ADDED Requirements

### Requirement: Task details in a dialog
For a user who chose the dialog (`appearance-preferences` "Task opening preference"), a task opened on a screen at least 1024 px wide, anywhere a task would otherwise open as its page, SHALL show in a centred dialog over the page instead, with the page dimmed and still in view behind it. A page that docks tasks beside its list itself (the Inbox's split, Process the Inbox) SHALL keep docking them. The dialog SHALL show the docked task as "Task panel layout" describes it: the checkbox, the title, the menu with Expand, Close, the facts, the custom fields, the subtasks, the attachments, the notes and the activity, with its body scrolling inside the dialog. Opening a subtask or the parent from it SHALL show that task in the same dialog. Escape (when no picker or menu inside it is open), a click outside the dialog and its Close SHALL close it, and focus SHALL return to the row or control that opened it. While it is open the page behind it SHALL NOT take focus or input. The task's address (`?task=`) SHALL be kept while it is open, as for a docked task. Below 1024 px the task SHALL open as before. The dialog's code SHALL load only when a task first opens in it.

#### Scenario: Open a task from a board
- **WHEN** a user who chose the dialog clicks a card on a project's board on a 1440 px wide screen
- **THEN** the task opens in a centred dialog with the board dimmed behind it, and the address stays on the board

#### Scenario: Close it
- **WHEN** the dialog is open and the user presses Escape or clicks outside it
- **THEN** it closes and focus is back on the task's row

#### Scenario: A picker inside it
- **WHEN** the When editor is open inside the dialog and the user presses Escape
- **THEN** the editor closes and the dialog stays open

#### Scenario: Narrow window
- **WHEN** a user who chose the dialog opens a task in a 900 px wide window or on a phone
- **THEN** the task opens as it would with "As a page"
