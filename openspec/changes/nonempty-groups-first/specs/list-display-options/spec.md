## ADDED Requirements

### Requirement: Groups with tasks first
A project's Display options SHALL offer **Group order** with **Groups with tasks first**, the default, and **Default order**, in the List layout while grouped by Section and in the Board layout while its columns are sections. With **Groups with tasks first**, the section groups with open top-level tasks SHALL come before the empty section groups, both as list headings and as board columns, and each set SHALL keep the sections' position order; in a list, a section whose only open tasks are in its Later SHALL count as having tasks, and the Completed column SHALL stay last. The option SHALL be stored on the project's personal preferences as boolean `nonempty_groups_first`, sync like the other display options, be personal in a shared project, and a missing or unknown value SHALL read as `true` (only an explicit `false` keeps the section order). Today's and label pages SHALL NOT offer it.

#### Scenario: Sections with tasks first in a list
- **WHEN** the project "Home" has sections Empty 1, Full and Empty 2 in that order, Full holds an open task, and the user chooses Group order → Groups with tasks first
- **THEN** the list shows Full, Empty 1 and Empty 2 in that order, and after sync the user's other device shows the same

#### Scenario: Columns with cards first on a board
- **WHEN** the board of "Home" shows the same sections as columns and the user chooses Groups with tasks first
- **THEN** Full's column comes before the empty columns, the Completed column if shown stays last, and the choice is also the list's

#### Scenario: Default unchanged
- **WHEN** the user never changed Group order
- **THEN** sections, empty ones included, keep the project's order
