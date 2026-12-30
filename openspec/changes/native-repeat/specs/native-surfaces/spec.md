## ADDED Requirements

### Requirement: Repeat from the native task page
With Native screens on, on an iPhone, Repeat on the native task page SHALL open a native menu with the task panel's presets (every day, every weekday, every week on the task's weekday, every month on its day, every year on its date), Doesn't repeat and Custom…, the current choice marked. A read-only or done task shows its rule without the menu.

#### Scenario: Every week
- **WHEN** the person opens Repeat on the task page of a task due on a Thursday and picks Every week on Thursday
- **THEN** the task repeats every Thursday, the row says so, and the toast offers Undo

#### Scenario: Stop repeating
- **WHEN** the person picks Doesn't repeat on a repeating task
- **THEN** the task no longer repeats

#### Scenario: Another rule
- **WHEN** the task repeats every 3 days and the person opens Repeat
- **THEN** Custom… is marked, and picking it opens the web task page

### Requirement: The Repeat menu writes as the task panel
A preset or Doesn't repeat picked in the task page's Repeat menu SHALL be written as the task panel writes it, with its Undo. Custom… SHALL open the web task page. Every word and every rule SHALL come from the web app.

#### Scenario: Undo
- **WHEN** the person picks Every day and then Undo in the toast
- **THEN** the task has its earlier rule again
