## ADDED Requirements

### Requirement: The list's keys on a task page
On a task page, with focus on the page and not in a field, the keys that act on a list's selected task SHALL act on the open task: F2 SHALL put the caret in its title with the text selected, c SHALL complete or reopen it, t SHALL open its date, d its deadline, e its estimate and b its Blocked by picker. A key that would change a task the person may not edit SHALL do nothing. Each key SHALL be listed in the shortcut help and the keyboard guide.

#### Scenario: Estimate from the keyboard
- **WHEN** a task page is open and the person presses e
- **THEN** the estimate opens for typing, as e does on the selected row of a list

#### Scenario: Rename from the keyboard
- **WHEN** a task page is open and the person presses F2
- **THEN** the title is focused with its text selected, and Enter saves it
