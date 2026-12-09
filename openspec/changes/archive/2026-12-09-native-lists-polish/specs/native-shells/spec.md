## ADDED Requirements

### Requirement: The list view's header, folds and sections
Over bridge version 2, the `list` view SHALL carry:
- the header's primary button with its route (the Inbox's Process);
- a project's mark colour, and its header line as the subtitle;
- for a row with subtasks in a list that nests, its fold;
- for a section the person can add to, the name of its add button;
- in the menu: Display options, and a project's other layouts.

The task actions `fold-row` (a row's id and `open`) and `layout` (`board`, `timeline` or `calendar`) SHALL fold a row where the web list keeps its folds, and save a project's layout as the web menu does. An older web app SHALL answer them `invalid`.

#### Scenario: A row's fold
- **WHEN** the native list sends `fold-row` for a parent with `open` false
- **THEN** the next `list` view has the parent's fold closed and no rows for its subtasks

#### Scenario: Display options
- **WHEN** the person chooses Display options in a native list's menu
- **THEN** the web list's display panel opens over the native screen

### Requirement: Quick add colours, placeholders and sections
The `quick-add` view SHALL carry:
- each span's colour, the web chip's hue;
- the dashed Project and Label placeholders while the line has neither.

A line MAY carry a section. When it does, the `quick-add` intent SHALL add the task to that section, unless the line names another project.

#### Scenario: A section on the line
- **WHEN** the native sheet sends "Buy stamps" with the route of project "Home" and its section "Errands"
- **THEN** the task is in "Home", in "Errands"

#### Scenario: Another project wins
- **WHEN** the same line is "Buy stamps #Work"
- **THEN** the task is in "Work", with no section
