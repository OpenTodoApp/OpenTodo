## MODIFIED Requirements

### Requirement: Configurable View and Workspace widget on Android

The Android shell SHALL provide a resizable View widget with independent, device-local workspace and view choices. The widget SHALL work offline from the web app's last publication. Completions SHALL go through the web app's normal operations and converge on sync.

#### Scenario: Choosing workspace and view when placing or reconfiguring the widget

- **WHEN** a person places a View widget, reconfigures it from the launcher or taps its header
- **THEN** the themed configuration sheet offers All workspaces or any combination of individual workspaces
- **AND** they can select one or more of Today, Upcoming, Inbox, published projects and saved lists in those workspaces
- **AND** saving updates just that widget immediately, while dismissing the sheet leaves its choices unchanged

#### Scenario: An existing widget

- **WHEN** the widget has an earlier single workspace or view choice
- **THEN** it keeps that selection without needing to be set up again

#### Scenario: Overlapping views

- **WHEN** several selected views contain the same task
- **THEN** it appears once in one list and counts once
- **AND** distinct projected dates stay read-only and outside the count
- **AND** the widget omits the combined count if truncated publications make the exact total unknown

#### Scenario: Completing or opening tasks from a View widget

- **WHEN** a person taps a completion circle
- **THEN** the widget hides the task across matching views and queues completion through the existing background web run
- **WHEN** they tap a task row
- **THEN** the app opens that task over the list that supplied the row

#### Scenario: Locked account hides task content

- **WHEN** an encrypted account is locked
- **THEN** the widget and picker reveal no task titles, workspace names, project names or saved view names
- **AND** the widget shows the locked state and only a count it can determine

### Requirement: Isolate workspace widget rows

The widget SHALL select and count rows within each chosen workspace before limiting the list. It SHALL use only published data, including offline. The All workspaces selection SHALL follow the synced visibility preference as each device receives updates. Explicit choices stay local.

#### Scenario: All follows the account setting

- **WHEN** a workspace is excluded from All workspaces and the app publishes again
- **THEN** an All workspaces widget leaves out that workspace, including its Inbox, projects and saved lists, regardless of the workspace open in the app

#### Scenario: Selecting a hidden workspace explicitly

- **WHEN** a person chooses two specific workspaces, one excluded from All workspaces
- **THEN** the widget includes both and excludes every other workspace

#### Scenario: Select a workspace absent from the publication

- **WHEN** a selected workspace or list disappears, moves out of scope or has no published data
- **THEN** it contributes no actionable rows and the remaining choices still apply
- **AND** the widget never widens the selection to all workspaces or substitutes a different view
