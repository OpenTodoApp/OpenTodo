## ADDED Requirements

### Requirement: Workspace on rows
When the user has more than one workspace, or while the view shows it, the "Show on rows" of a list view's display panel and of the New view page SHALL offer a Workspace toggle, off by default for every view, existing and new. Turned on, each row and card of the view SHALL show the name of the task's workspace with its mark, and the project cell SHALL then leave out the workspace mark it carries in All workspaces. The choice SHALL be stored on the view as the value `+workspace` in `hidden_props`, which otherwise names the hidden properties; the API SHALL accept it there. A build that does not know the value SHALL ignore it. The change SHALL be written as an operation that works offline and converges like every other display option.

#### Scenario: Off by default
- **WHEN** a user with the workspaces "Work" and "Home" opens an existing view
- **THEN** no row shows a workspace, and "Show on rows" offers Workspace turned off

#### Scenario: Turn it on
- **WHEN** the user turns on Workspace under "Show on rows" of a view matching tasks of both workspaces
- **THEN** each row shows "Work" or "Home", the view stores `+workspace` in `hidden_props`, and other devices show it after sync

#### Scenario: One workspace
- **WHEN** the user has one workspace
- **THEN** "Show on rows" does not offer Workspace

#### Scenario: API
- **WHEN** a script PATCHes `{"hidden_props":["+workspace"]}` on a list view with a bearer token
- **THEN** the view is updated, and `{"hidden_props":["+colour"]}` is rejected with 400
