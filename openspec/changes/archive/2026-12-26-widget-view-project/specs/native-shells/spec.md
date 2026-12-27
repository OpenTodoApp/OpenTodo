## MODIFIED Requirements

### Requirement: Saved views in the Project widget

The web app SHALL publish the saved list views, not dashboards, in the sidebar’s order, each with its open tasks in the view’s own order and the same rows as a project, and only ids and counts while an encrypted account is locked. The Android Project widget’s picker SHALL list them under a **Views** heading after the projects, the iPhone Project widget’s settings SHALL list them after the projects, and a widget showing a view SHALL open `/views/<id>`. Each of a view's rows SHALL carry the name of the task's project, none without one, and the Android Project widget SHALL show it on the row's detail line and say it, as the Today widget does.

#### Scenario: Picking a saved view

- **WHEN** someone has a saved view “Picked today” and picks it for a Project widget
- **THEN** the widget shows the view’s name and its open tasks, and tapping it opens the view

#### Scenario: Dashboards are left out

- **WHEN** a saved view is a dashboard
- **THEN** the picker does not list it

#### Scenario: A view's rows name their project

- **WHEN** a Project widget on Android shows a saved view with "Buy paint" in Home and "Call the bank" in no project
- **THEN** "Buy paint" shows "Home" under its title and "Call the bank" shows no project
