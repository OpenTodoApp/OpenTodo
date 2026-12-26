## MODIFIED Requirements

### Requirement: Configurable View and Workspace widget on Android

The Android shell SHALL provide a resizable View widget with independent, device-local workspace and view choices. The widget SHALL work offline from the web app's last publication. Completions SHALL go through the web app's normal operations and converge on sync.

#### Scenario: Choosing workspace and view when placing or reconfiguring the widget

- **WHEN** a person places a View widget, reconfigures it from the launcher or taps its header
- **THEN** the themed configuration sheet offers an independent choice of All workspaces or specific workspaces for each selected Today, Upcoming and Inbox view
- **AND** they can select one or more of Today, Upcoming, Inbox, published projects and saved lists grouped by their own workspace
- **AND** saving updates just that widget immediately, while dismissing the sheet leaves its choices unchanged

#### Scenario: Independent choices

- **WHEN** a person chooses Today in Home, Inbox in Work and Upcoming in All workspaces
- **THEN** changing the Inbox selection leaves Today and Upcoming unchanged
- **AND** the combined list includes only rows from the respective selections even offline
- **AND** a view with no selected workspace cannot be saved as All implicitly

#### Scenario: Project and saved list choices

- **WHEN** a person selects a project or saved list under a workspace
- **THEN** it uses that workspace without another workspace picker and remains independent of the built-in views

#### Scenario: Opening a workspace selection

- **WHEN** a person taps the workspace summary on a selected Today, Upcoming or Inbox row
- **THEN** the workspaces expand under that row, one row at a time, and the other views keep their selections
- **AND** choosing All workspaces replaces only that row’s specific choices

#### Scenario: Progress in the View widget header

- **WHEN** the widget knows its combined open count
- **THEN** its header shows that count inside the Today widget’s ring
- **AND** the arc uses today’s published completions across the included workspaces, counting each workspace once and reflecting pending ticks offline until sync converges
- **AND** without reliable completion data the track shows the count without an arc or completion summary
- **AND** without a reliable open count the header omits the ring
- **AND** the ring and heading both reopen this widget’s picker

#### Scenario: An existing widget

- **WHEN** the widget has a previous single choice or one workspace selection shared by several views
- **THEN** it keeps that selection for each view without needing to be set up again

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
- **THEN** each view following All workspaces leaves out that workspace regardless of the workspace open in the app
- **AND** an explicit choice of that workspace in a different view is unaffected

#### Scenario: Selecting a hidden workspace explicitly

- **WHEN** a person chooses two specific workspaces, one excluded from All workspaces
- **THEN** that view includes both and excludes every other workspace

#### Scenario: Select a workspace absent from the publication

- **WHEN** a selected workspace or list disappears, moves out of scope or has no published data
- **THEN** it contributes no actionable rows and the remaining choices still apply
- **AND** the widget never widens the selection to all workspaces or substitutes a different view
