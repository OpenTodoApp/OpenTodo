## MODIFIED Requirements

### Requirement: Create subtasks
The user SHALL be able to add a subtask from an "Add subtask" input in the parent's detail panel, by pressing `a` with a task selected in a list, by choosing Add subtask in the task's row menu in a project or the Inbox, from the "Add a subtask" line at the end of the parent's visible subtasks in a list that shows them ("Add-subtask line in lists"), and from a check-list line in the parent's notes with Make subtask (`rich-text-editing`). `a` SHALL open the add-subtask line under the selected writable row in the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places, whether selection came from a qualifying click, `j`/`k` or the arrow keys. This applies with either task-opening preference (`task-list-presentation` "A click selects the row, a second click edits its title"). `a` typed while a title or another field is being edited SHALL stay text in that field. A new subtask SHALL inherit the parent's project. Each of these lines, except Make subtask, SHALL read what is typed as quick add does while parsing is on for the device (`natural-language-capture`): its dates and times, deadline, start, priority, labels (a new name becomes a label), repeat, estimate, time spent, energy, part of the day, reminders, links and `&name` assignees SHALL be set and their words left out of the title. While the user types, each recognised span SHALL be tinted in the field with one dismissible chip per attribute under it, and a dismissed chip's words SHALL stay in the title. A `#name` SHALL not be read and SHALL stay in the title, so the subtask never leaves its parent's project (GitHub issue #3326), and a note under the line SHALL say that a subtask stays in its parent's project. Without such words, or with parsing off, it SHALL default to priority 4 and no due date, and SHALL appear beneath its parent immediately, including offline. It synchronizes when the device reconnects and converges through the existing creation operation. One made from a checked line SHALL be created completed.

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

#### Scenario: Attributes typed in the line
- **WHEN** the user types "Book hotel friday p1 every month #Travel" in the "Add subtask" input of "Plan trip", with a project "Travel", and presses Enter
- **THEN** a subtask "Book hotel #Travel" of "Plan trip" is created in the parent's project, due Friday, with priority 1 and the rule "every month", and before Enter "friday", "p1" and "every month" were tinted with a chip each, "#Travel" was not, and the note "A subtask stays in its parent's project" showed under the line

#### Scenario: Kept as text
- **WHEN** the user types "Call mum tomorrow" in the list's add-subtask line, dismisses the due chip and presses Enter
- **THEN** the subtask is titled "Call mum tomorrow" and has no due date

#### Scenario: Parsing off
- **WHEN** parsing is off on the device and the user adds the subtask "Pack p2"
- **THEN** it is titled "Pack p2" with priority 4 and no chip was shown
