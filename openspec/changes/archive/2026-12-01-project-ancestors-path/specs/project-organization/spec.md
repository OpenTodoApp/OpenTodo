## ADDED Requirements

### Requirement: The path above a sub-project
From 768 px, a sub-project's page header SHALL show the projects above it before its name, in the same pattern as a task's path: the top-level project first, then the parents down to the nearest one, each followed by a chevron, then the sub-project's mark and name as the page's title, which can still be renamed there. Every project above SHALL be reachable from the path by pointer and by keyboard: the top-level project and the nearest parent are steps that open their project with a click, Enter or Space, and two or more projects between them fold into one "…" menu button whose items open them, as a task's parents in between do. The path SHALL be a navigation landmark named "Project path" and SHALL read from the start of the line in a right-to-left language, its chevrons pointing along it. A top-level project's header SHALL be as before, with no path. The path SHALL name the projects the sidebar nests the sub-project under: a missing, deleted or archived parent ends it, and a cycle from concurrent moves breaks where the sidebar breaks it, so no project is shown as its own ancestor. It is derived from local data, so it is correct offline and follows a project moved on another device once that syncs, without a reload; it writes nothing.

#### Scenario: Three levels
- **WHEN** the user opens "Client A", under "Halloween" under "Clients", in a 1280 px window
- **THEN** the header reads "Clients › Halloween › Client A" with "Client A" as the title, and activating "Halloween" opens Halloween, whose header reads "Clients › Halloween"

#### Scenario: Four levels
- **WHEN** "Clients" is itself under "Work" and the user opens "Client A"
- **THEN** the header reads "Work › … › Halloween › Client A", and the "…" menu lists "Clients"

#### Scenario: By keyboard
- **WHEN** focus is before the header of that four-level "Client A" and the user presses Tab
- **THEN** focus reaches "Work", the "…" button, "Halloween" and the name "Client A" in that order; Enter on "…" opens the menu with "Clients" focused, and Enter there opens Clients

#### Scenario: A top-level project
- **WHEN** the user opens "Clients", which has no parent
- **THEN** the header shows its mark and name as before, with no path

#### Scenario: Right to left
- **WHEN** the app is in Arabic and the user opens "Client A"
- **THEN** the path starts at the right edge with "Clients", its chevrons point to the left, and Tab moves through it from right to left

#### Scenario: Moved on another device
- **WHEN** "Client A" is open and another device moves "Halloween" under "Seasonal", which syncs
- **THEN** the header reads "Seasonal › Halloween › Client A" without a reload

#### Scenario: A parent that is gone
- **WHEN** "Halloween" is deleted while "Client A" still names it as parent
- **THEN** "Client A" shows no path, as it shows at the top level of the sidebar

#### Scenario: An archived parent
- **WHEN** "Halloween" is archived while "Client A" is not
- **THEN** "Client A" shows no path, as it shows at the top level of the sidebar

#### Scenario: A cycle from concurrent moves
- **WHEN** one device puts "Halloween" under "Client A" while another puts "Client A" under "Halloween", and the sidebar shows "Client A" on top with "Halloween" under it
- **THEN** "Client A" shows no path and "Halloween" reads "Client A › Halloween"
