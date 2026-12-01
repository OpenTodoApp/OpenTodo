## ADDED Requirements

### Requirement: Sidebar destination scroll position

Selecting a different destination in the Tasks sidebar, including the phone drawer, SHALL open the destination at the top of the main content scroll region. Reselecting the current destination SHALL keep the scroll position. Returning from a task to its originating list SHALL keep the existing list position restoration. The rule applies offline and changes no synced data.

#### Scenario: Switch between long lists
- **WHEN** the user scrolls down in Today and selects a project from the sidebar
- **THEN** the project opens at the top even when it contains enough tasks to scroll

#### Scenario: Reselect the current destination
- **WHEN** the user scrolls down and selects that same destination again in the sidebar
- **THEN** the list stays at its current scroll position

#### Scenario: Return from a task page
- **WHEN** the user opens a task as a page from a scrolled list and closes the task page
- **THEN** the originating list returns to its prior scroll position with the task selected
