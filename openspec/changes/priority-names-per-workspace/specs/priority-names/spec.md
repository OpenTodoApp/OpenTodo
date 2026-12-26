## ADDED Requirements

### Requirement: Names per workspace
Each user SHALL be able to give the four levels other names in any workspace they belong to. A level a workspace does not name SHALL inherit the user's general name for it, and that the default. Wherever a level is shown, the names of the device's current workspace SHALL apply; in All workspaces the general names SHALL apply. The names SHALL follow the rules of the general names: one line of at most 24 characters, personal, never seen by other members, and never changing a task's stored priority. They SHALL be written as one operation on the user's personal preferences, so they work offline and take effect at once on the editing device, and SHALL converge by last-writer-wins on that one value. They SHALL be part of the JSON export. A client that does not know the field SHALL keep showing the general names.

#### Scenario: Two workspaces
- **WHEN** the general names are "Urgent" and "Important" for levels 1 and 2, and in the workspace Orders level 1 is named "Paid"
- **THEN** in Orders a priority-1 task reads "Paid" and a priority-2 task "Important", and in the Personal workspace they read "Urgent" and "Important"

#### Scenario: All workspaces
- **WHEN** Orders names level 1 "Paid" and the person opens All workspaces
- **THEN** a priority-1 task from Orders reads with the general name

#### Scenario: Switch workspace
- **WHEN** the person switches from Personal to Orders
- **THEN** the names change in lists, pickers and chips without a reload

#### Scenario: Reset one workspace
- **WHEN** the person chooses Reset on the Priorities card of Orders
- **THEN** Orders shows the general names again and the names of every other workspace are unchanged

#### Scenario: Other member
- **WHEN** Ana names level 1 "Paid" in the shared workspace Orders and Ben opens it
- **THEN** Ben sees his own names

#### Scenario: Offline and sync
- **WHEN** the installed app is offline and the person names level 2 "Deposit" in Orders
- **THEN** it is shown at once and reaches their other devices on the next sync

#### Scenario: Concurrent renames
- **WHEN** device A names level 1 in Orders and device B names level 1 in Personal, both offline, and both sync
- **THEN** every device ends with the same names, those of the write with the greater timestamp

#### Scenario: Malformed value
- **WHEN** the stored value is not an object of four-name lists
- **THEN** every workspace shows the general names and the stored value is not rewritten until the person renames

### Requirement: Priorities card in a workspace's settings
When the person has two or more workspaces, Settings → Workspaces → a workspace → General SHALL have a Priorities card for every member, with one text field per level beside its colour, in order 1 to 4, and a Reset action. An empty field SHALL show as its placeholder the name it inherits. Changes SHALL apply as the user types. Every control SHALL be reachable by keyboard, and at 360 px the fields SHALL stack with targets at least 44 px tall.

#### Scenario: Placeholder shows the inherited name
- **WHEN** the general name of level 1 is "Urgent" and Orders has none
- **THEN** the level 1 field of Orders is empty with the placeholder "Urgent"

#### Scenario: One workspace
- **WHEN** the person has only one workspace
- **THEN** its General page has no Priorities card
