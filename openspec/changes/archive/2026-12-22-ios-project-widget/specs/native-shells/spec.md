## ADDED Requirements

### Requirement: Project widget on the iPhone

On iOS 17 and later the app SHALL offer a Project widget in the medium and large sizes that shows the open tasks of one published project or saved view, in the published order, with the Today widget’s completion circles and row links. Its settings SHALL offer the published projects, then the saved views, and none while the account is locked; each widget SHALL keep its own choice. A tap outside a task SHALL open the project or the view; a choice the publication no longer lists SHALL say so.

#### Scenario: Picking a project

- **WHEN** someone adds the Project widget and picks “Garden” in its settings
- **THEN** it shows Garden’s open tasks and count, and a tap on its header opens Garden

#### Scenario: Locked account

- **WHEN** an encrypted account is locked
- **THEN** the settings offer nothing and the widget shows the count only

## MODIFIED Requirements

### Requirement: Saved views in the Project widget

The web app SHALL publish the saved list views, not dashboards, in the sidebar’s order, each with its open tasks in the view’s own order and the same rows as a project, and only ids and counts while an encrypted account is locked. The Android Project widget’s picker SHALL list them under a **Views** heading after the projects, the iPhone Project widget’s settings SHALL list them after the projects, and a widget showing a view SHALL open `/views/<id>`.

#### Scenario: Picking a saved view

- **WHEN** someone has a saved view “Picked today” and picks it for a Project widget
- **THEN** the widget shows the view’s name and its open tasks, and tapping it opens the view

#### Scenario: Dashboards are left out

- **WHEN** a saved view is a dashboard
- **THEN** the picker does not list it
