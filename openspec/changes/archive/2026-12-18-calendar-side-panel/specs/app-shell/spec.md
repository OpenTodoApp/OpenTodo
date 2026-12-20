## MODIFIED Requirements

### Requirement: The panel slot has an address
The shell SHALL own one panel slot to the right of the content. It SHALL host project activity, project history and the calendar's planning list, one at a time. From 1024 px it SHALL host a task only on a page that keeps a split: Process the Inbox, the Inbox, and with the side panel preference the lists and the calendar views of `web-app` "Task details in a side panel", where a task takes the planning list's place until it closes. Everywhere else a task opens as its page at `/task/<id>` (see `web-app` "Task page"). A docked task's id SHALL be in the address (`?task=<id>`), so reloading or sharing the link reopens it; a `?task=<id>` address opened on any other page SHALL open the task's page. Escape or Close SHALL empty the slot and return focus to the row or control that opened it; with the side panel, Escape on the list leaves the panel as it is and Close also closes the side panel (see `web-app` "Task details in a side panel").

#### Scenario: Reload with a task open
- **WHEN** the user has a task's page open, opened from Upcoming, and reloads
- **THEN** the same task's page opens, and Close goes to the task's own list

#### Scenario: One occupant
- **WHEN** project activity is shown in the slot and the user opens a task
- **THEN** the task opens as its page and the slot is empty behind it

#### Scenario: A list with the side panel docks the task
- **WHEN** a user with the side panel preference clicks a task in a project on a 1440 px wide screen
- **THEN** the task shows in the slot beside the project's list, the address is the project's with `?task=<id>`, and no page opens
