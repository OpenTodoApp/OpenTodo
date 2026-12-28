## ADDED Requirements

### Requirement: A quick sheet for a task on iPhone
With Native screens on, on an iPhone (the phone layout), a tap on a row of a native list, or a swipe left on it, SHALL open a native sheet over the list at once, without waiting for the web page. The sheet SHALL show the task's title, editable; When, with Today, Tomorrow, Next week and No date applied in one tap, the current one marked, and Choose… opening the web app's date sheet; Project, opening the web app's project picker; Priority, with the four priorities to pick; and Open details, which closes the sheet and opens the task page. Every word and every change SHALL come from the web app, each change through the same write the web app's own row makes, with its Undo. Offline, the changes SHALL go to the outbox and converge as every task change does. A task in a project shared read-only SHALL show its values without changes. When the web app cannot give the sheet (an older server, a locked account, a task that is gone), the tap SHALL open the task page as before. Tablets and Android keep opening the task page.

#### Scenario: Date in one tap
- **WHEN** the person taps a row on the native Today and taps Tomorrow in the sheet
- **THEN** the task is due tomorrow, Tomorrow is marked, and the toast offers Undo

#### Scenario: Rename
- **WHEN** the person edits the title in the sheet and confirms
- **THEN** the task has the new title everywhere after sync

#### Scenario: Open details
- **WHEN** the person taps Open details
- **THEN** the sheet closes and the task page opens as a tap on the row opened it before

#### Scenario: Older server
- **WHEN** the web app has no sheet to give
- **THEN** a tap on the row opens the task page

#### Scenario: Offline
- **WHEN** the phone is offline and the person picks Next week
- **THEN** the change shows at once and reaches the server once the phone is online
