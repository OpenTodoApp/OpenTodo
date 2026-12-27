## ADDED Requirements

### Requirement: Native lists move a row into another section by a drag
With Native screens on, in the Android and iPhone apps, a hold and a move SHALL carry a row into another section where the web list's drag carries it: another day of Upcoming, another part of the day in Today with day parts on, another project's group in Today grouped by Project (a project the person may edit), and another section of the Inbox or of a project in its List layout the person may edit. A label's groups, Earlier, Completed, a section's Later group and a sub-project's block SHALL keep their rows. The row SHALL land in the section of the nearest heading or row above it, beside its new neighbours, and SHALL show there at once. The drop SHALL be written as the web list's drop writes it, in one step with Undo: the new day, keeping the time and moving a span whole, and the line's place in the day order; the new part of the day; the new project, without a section; or the new section, the task leaving its parent and going beside its new top-level neighbour, or last in a section that has none. A drop the web app refuses (a timed task into Any time, a series' date already taken, a project the person may not edit, above the first heading) SHALL write nothing, and the row SHALL go back. Offline the change is stored as operations and synced with the next sync. An app or web app from before this change SHALL keep each row in its own section, as before.

#### Scenario: Plan Thursday in Upcoming
- **WHEN** the person holds "Book dentist" on Tuesday in the native Upcoming and moves it under "Call Ada" on Thursday
- **THEN** the row shows on Thursday below "Call Ada", a message says the date changed with Undo, and the web Upcoming shows it on Thursday in the same place after the next sync

#### Scenario: Into the evening
- **WHEN** Today shows its parts of the day and the person drags an untimed task from Morning to Evening
- **THEN** the task moves to Evening, with Undo

#### Scenario: Into another section
- **WHEN** the person drags a project's task under the heading "Later", a section with no tasks
- **THEN** the task moves to Later, last, and the message says "Moved to Later" with Undo

#### Scenario: Into another project's group
- **WHEN** Today is grouped by Project and the person drags a task of Home into Work's group
- **THEN** the task moves to Work, without a section, and takes its place in Today's order

#### Scenario: An older web app
- **WHEN** an app with this change shows a list from a web app before it
- **THEN** no section is marked `across`, each row moves only within its own section, and nothing else is written
