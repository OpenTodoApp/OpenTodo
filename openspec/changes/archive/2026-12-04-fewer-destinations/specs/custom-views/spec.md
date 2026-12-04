## MODIFIED Requirements

### Requirement: Saved filters and boards in the user interface
The user interface SHALL call saved views "views" and dashboards "dashboards", so that "board" only names a project's board layout: the sidebar group, the primary destination and the overview are "Views", the overview's sections are "Built-in views", "Saved views" and "Dashboards", its actions are "New view" and "New dashboard", the page that builds a new query is "New view" with no other heading over its filter panel, and a view's header reads "Views › <name>", where "Views" opens the overview. The addresses SHALL be `/views` (the overview), `/views/new` (the New view page, with an optional `?q=` query) and `/views/<id>` (a view or a dashboard). The earlier addresses `/filter` and `/view/<id>` SHALL keep working and SHALL be replaced in place by the new ones without adding a history entry. Data, operations, the API and the export keep their names (`view`, `kind: dashboard`, `/api/v1/views`); the query language stays "filter queries", and the conditions of a view are its filter.

#### Scenario: Group name
- **WHEN** the user looks at the sidebar
- **THEN** the group is titled "Views" and its overview page is titled "Views" with "Built-in views", "Saved views" and "Dashboards" as its sections

#### Scenario: One name for the New view page
- **WHEN** the user opens New view
- **THEN** the header reads "Views › New view", and the filter panel under it shows how many tasks match with no "Filter" heading

#### Scenario: View header
- **WHEN** the user opens "Waiting for"
- **THEN** the header reads "Views › Waiting for", and choosing "Views" opens the overview

#### Scenario: Old address
- **WHEN** the user opens a bookmark to `/view/<id>` or `/filter`
- **THEN** the view or the New view page opens and the address bar shows `/views/<id>` or `/views/new`, and Back leaves the app as before

### Requirement: New board chooser
The **New dashboard** action on the Views page SHALL offer a choice between an empty dashboard and the built-in dashboard templates, each with a one-line description, before asking for a name. Creating from a template SHALL write its saved filters and the dashboard as ordinary view operations in one batch, in the current workspace (the same stamp a view saved there gets; none in the default workspace), applied locally first and working offline, so every part can be renamed, edited, unpinned or deleted afterwards.

#### Scenario: Empty board as before
- **WHEN** the user chooses New dashboard, then "Empty dashboard", and names it "Morning"
- **THEN** an empty dashboard "Morning" opens, as the New board action did before

#### Scenario: Template offline
- **WHEN** the device is offline and the user creates a dashboard from a template
- **THEN** the dashboard and its filters are usable at once on this device and appear on the user's other devices after the network returns

#### Scenario: Created in the current workspace
- **WHEN** the current workspace is Work and the user creates a dashboard from a template
- **THEN** the dashboard and its filters are saved in Work, and none of them is in the default workspace

## ADDED Requirements

### Requirement: Built-in views
The Views page SHALL list, before the saved views, the built-in views Waiting, Someday and Assigned to me (the last only while the user is a member of a shared project), each opening its own list at `/waiting`, `/someday` or `/assigned` with the same tasks as before. Each row SHALL have the saved views' trailing slots: its count, its Pin action, and the menu's width left empty, so the Pin actions line up; the page header carries no count, since each section bar has its own. A built-in view's page SHALL be titled "Views › <name>" like a saved view's, with Views marked current in the sidebar. A pinned built-in view SHALL be a Favourites entry of the kind `list` (`list:waiting`, `list:someday`, `list:assigned`) in the user's synced favourites, ordered and unpinned like any favourite; nothing else is written. A built-in view SHALL not be renamed, edited or deleted. Pins are written offline through the outbox and converge by last-writer-wins on the favourites list; a client that predates this change keeps a `list:` entry as an unknown kind.

#### Scenario: Pin Waiting
- **WHEN** the user chooses Pin on Waiting on the Views page
- **THEN** Waiting appears in the Favourites group on every device of that user after sync, opens `/waiting`, and the Views page offers Unpin

#### Scenario: Pinned offline
- **WHEN** the device is offline and the user pins Someday
- **THEN** Someday is in the Favourites group at once and the pin reaches the user's other devices once the network returns

#### Scenario: Rows line up
- **WHEN** the user opens the Views page with one saved view and three Someday tasks
- **THEN** Someday's row shows 3 and its Pin sits in the same column as the saved view's Pin

#### Scenario: Title of a built-in view
- **WHEN** the user opens Waiting from the Views page
- **THEN** its title reads "Views › Waiting", "Views" goes back to the Views page, and Views is current in the sidebar

#### Scenario: Assigned to me only when shared
- **WHEN** a user who shares no project opens the Views page
- **THEN** it lists Waiting and Someday, and no Assigned to me
