## MODIFIED Requirements

### Requirement: Create subtasks
The user SHALL be able to add a subtask from an "Add subtask" input in the parent's detail panel, by pressing `a` with a task selected in a list, by choosing Add subtask in the task's row menu in a project or the Inbox, from the "Add a subtask" line at the end of the parent's visible subtasks in a list that shows them ("Add-subtask line in lists"), and from a check-list line in the parent's notes with Make subtask (`rich-text-editing`). `a` SHALL open the add-subtask line under the selected writable row in the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places, whether selection came from a qualifying click, `j`/`k` or the arrow keys. This applies with either task-opening preference (`task-list-presentation` "A click selects the row, a second click edits its title"). `a` typed while a title or another field is being edited SHALL stay text in that field. A new subtask SHALL inherit the parent's project. A line typed in one of these fields SHALL be read with quick-add syntax while parsing is on for the device (`natural-language-capture`): its dates and times, priority, labels the account already has, repeat, estimate, energy and part of the day SHALL be set and their words left out of the title, while a `#name` SHALL not be read and SHALL stay in the title, so the subtask never leaves its parent's project (GitHub issue #3326). Without such words, or with parsing off, it SHALL default to priority 4 and no due date, and SHALL appear beneath its parent immediately, including offline. It synchronizes when the device reconnects and converges through the existing creation operation. One made from a checked line SHALL be created completed.

#### Scenario: Add from the detail panel
- **WHEN** the user types "Book hotel" in the "Add subtask" input of "Plan trip" and presses Enter
- **THEN** "Book hotel" appears indented under "Plan trip" in the same project and the input stays focused for the next entry

#### Scenario: Add from the keyboard offline
- **WHEN** the device is offline, "Plan trip" is selected and the user presses `a`, types a title and presses Enter
- **THEN** the subtask is shown under "Plan trip", survives a reload and is uploaded when the network returns

#### Scenario: Click, then a
- **WHEN** the user clicks the title of "Plan trip" in Today with a mouse on a 1280 px screen and presses `a`, with the task page preference, and again with the side panel, and again in a project and in the Inbox
- **THEN** each time the add-subtask line opens under "Plan trip", and the title of "Plan trip" is unchanged

#### Scenario: Typing in the title
- **WHEN** the user is editing the title of "Plan trip" in place and types `a`
- **THEN** the letter is added to the title and no add-subtask line opens

#### Scenario: Add from the row menu
- **WHEN** the user presses and holds "Plan trip" on a phone, chooses Add subtask, types "Book hotel" and sends it
- **THEN** "Book hotel" appears under "Plan trip" and the line stays open for the next subtask

#### Scenario: Add from the list's add line
- **WHEN** "Plan trip" shows its subtasks in a project and the user types "Book hotel" in the "Add a subtask" line under them and presses Enter
- **THEN** "Book hotel" appears indented under "Plan trip", above the line, and the input stays focused for the next entry

#### Scenario: From a checked line
- **WHEN** the user chooses Make subtask on the checked line "Pack charger" in the notes of "Plan trip"
- **THEN** "Pack charger" appears under "Plan trip" as a completed subtask and the parent's progress counts it

#### Scenario: A typed line is read like quick add
- **WHEN** the user types "Book hotel tomorrow p1 #Work" in the "Add subtask" input of "Plan trip" and presses Enter
- **THEN** the subtask "Book hotel #Work" is due tomorrow with priority 1, in the project of "Plan trip"
