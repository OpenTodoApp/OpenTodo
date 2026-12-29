## MODIFIED Requirements

### Requirement: Saved views in the Project widget

The web app SHALL publish the saved list views, not dashboards, in the sidebar’s order, each with its open tasks in the view’s own order and the same rows as a project, and only ids and counts while an encrypted account is locked. The Android Project widget’s picker SHALL list them under a **Views** heading after the projects, the iPhone Project widget’s settings SHALL list them after the projects, and a widget showing a view SHALL open `/views/<id>`. Each of a view's rows SHALL carry the name of the task's project, none without one, and the Android Project widget SHALL show it on the row's detail line and say it, as the Today widget does. The publisher SHALL resolve workspace names and inherited task workspaces for the saved view filter, including a view chosen to appear on Today.

#### Scenario: Picking a saved view

- **WHEN** someone has a saved view “Picked today” and picks it for a Project widget
- **THEN** the widget shows the view’s name and its open tasks, and tapping it opens the view

#### Scenario: Dashboards are left out

- **WHEN** a saved view is a dashboard
- **THEN** the picker does not list it

#### Scenario: A view's rows name their project

- **WHEN** a Project widget on Android shows a saved view with "Buy paint" in Home and "Call the bank" in no project
- **THEN** "Buy paint" shows "Home" under its title and "Call the bank" shows no project

#### Scenario: A workspace filter matches inherited and direct membership

- **WHEN** a saved list names Home and Work and a matching task belongs to Work through its project or parent
- **THEN** the Project widget includes it even when the app is in another workspace, and excludes tasks in other workspaces

## ADDED Requirements

### Requirement: Workspace choices for Today and Inbox in the Android Project widget

When the web app supplies workspace lists, the Android Project widget SHALL offer Today and Inbox alongside its project and saved view choices. Each instance SHALL keep its own choice of one or more workspace ids or All workspaces. The latter SHALL follow the workspaces included in All workspaces. The web app SHALL decide membership by the same rules as its built-in lists. Within each workspace rows SHALL follow the published order. A task SHALL open and complete through the existing widget actions. Missing choices SHALL NOT expand to other workspaces. Locked publications SHALL contain no workspace names or task rows. Signing out SHALL forget the choices.

#### Scenario: Returning to another widget after completing a task

- **WHEN** a completion hides a task shared by two Project widgets and the launcher reconnects the second one
- **THEN** the second widget's rows and count reflect the same pending completion, including after an older publication still lists the task in its workspace
- **AND** a locked publication leaves neither widget showing a cached row

#### Scenario: Loading and showing dates

- **WHEN** a scoped Today list has open tasks
- **THEN** the widget does not claim it is empty while rows load
- **AND** only a task marked overdue by the web engine gets the overdue date and announcement

#### Scenario: Two widgets stay independent

- **WHEN** a Today widget selects Home and Work, an Inbox widget selects Home, and the app switches to School
- **THEN** Today keeps the Home and Work tasks for today and Inbox keeps only unplaced Home tasks, excluding scheduled tasks and children of a placed task

#### Scenario: The counted workspaces change

- **WHEN** a Project widget shows Today for All workspaces and Work is excluded from All workspaces
- **THEN** the next publication removes Work from that widget without changing a widget explicitly set to Work

#### Scenario: A choice disappears

- **WHEN** the only workspace a widget selected disappears or its account is locked
- **THEN** the widget shows no rows from any workspace

#### Scenario: Older installations

- **WHEN** a publication has no workspace lists
- **THEN** the existing Project widget still offers its projects and saved views and keeps the configured choice
