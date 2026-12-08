## ADDED Requirements

### Requirement: List view over the bridge
Over bridge version 2 the web app SHALL provide a `list` view for a list's route (Inbox, Upcoming, a project, a label) that lists exactly what the phone list for that route lists, in the same shape as the `today` view: each row with the phone row's facts, priority, actions and accessible name, the sections with their headings, counts (also in words, for a screen reader) and folds, the cards for the parts that stay web, the menu, and for Upcoming the week of days with their counts and each day's events. The page's `navigated` event SHALL say whether its route is a list the view draws, SHALL not be sent for the root while the launch's start view still opens, and a route it does not draw SHALL give the title alone. The `task` intent SHALL also fold and unfold a section, storing the fold where the web list stores it, and SHALL open the web project picker for one task. Locked accounts, deleted tasks and offline changes follow the `today` view's rules.

#### Scenario: Same content
- **WHEN** a project with two sections, one folded, is open in the web list and its `list` view is computed at the same moment
- **THEN** both list the same tasks in the same sections and order, with the same details, and the folded section is folded in both

#### Scenario: A fold the web list keeps
- **WHEN** the person folds a project's section in the native list, then turns Native screens off and opens the project
- **THEN** the web list shows the section folded, as a fold made in the web list on that device would be

#### Scenario: A board
- **WHEN** the person switches a project from List to Board while its native list is shown
- **THEN** the page reports the route is not a native list, and the web board shows
