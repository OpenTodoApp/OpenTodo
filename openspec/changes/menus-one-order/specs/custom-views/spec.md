# Spec Delta

## MODIFIED Requirements

### Requirement: View menu actions
Every saved view SHALL have one action menu, the same in the sidebar, the views overview, the view header and on dashboards, in the order of every object menu (`action-menus`): Rename, Appearance… (its icon), "Pin to sidebar" (or "Unpin from sidebar" while pinned, with the pin icon); Move up and Move down, each only where the view can go; a checkable "Start view on this device", and for a list view Display mode and "Make a routine"; then Delete view. Deleting SHALL require confirming a dialog stating that tasks are not affected. Pin, order and rename are operations that work offline and converge; the start view stays a per-device preference. A row of the views overview SHALL show the view's mark, its name, its open count (or its error mark) and its menu button, and SHALL NOT show its query, its number of panels or a separate pin button: pinning is the menu's "Pin to sidebar".

#### Scenario: Same menu everywhere
- **WHEN** the user opens the menu of "Waiting" from the sidebar and then from the view header
- **THEN** both menus list the same items in the same order, with the same pin wording and the same checked start view

#### Scenario: Start view is checked
- **WHEN** "Waiting" is the start view on this device and the user opens its menu
- **THEN** "Start view on this device" is checked; activating another view's item moves the check there and is not synced to other devices

#### Scenario: Delete needs confirmation
- **WHEN** the user chooses "Delete view" on "Waiting"
- **THEN** a dialog names the view and says its tasks are not affected, and the view is deleted only after "Delete view" is pressed, offline included

#### Scenario: Move within Favourites
- **WHEN** "Waiting" is pinned and second among the favourites, and the user chooses Move up from its menu in the Favourites group
- **THEN** it moves up among the favourites, its position among the saved filters is unchanged, and its menu there now offers Move down and no Move up

#### Scenario: A quiet overview row
- **WHEN** the user opens the views overview with the pinned view "Deep work" (query `@deep-work | p1`, 2 open tasks)
- **THEN** its row shows its mark, "Deep work", 2 and its menu button, with no query and no Pin or Unpin button, and its menu offers "Unpin from sidebar"

### Requirement: Convert a column rule into an automation rule
A board column's Rule dialog and a saved filter's action menu SHALL offer "Make a routine" (OpenSpec `automation-rules`; the Routines page's name for a rule), opening the rule editor with the actions set to the column's on-drop rule and the condition built from the structural terms of the filter's query (`#project`, `##project`, `@label`, `no labels`, `no project`, `p1`–`p4`, `no date`, `overdue`, `today`, `due <= today`, `blocked`, `habit`, `origin: kind`); any other term SHALL be named in the editor as not carried over. The trigger defaults to "a task is created" and the user chooses before saving. The saved filter and the board SHALL be unchanged by the conversion.

#### Scenario: Convert a quadrant
- **WHEN** the user opens Arrange on the Eisenhower board, chooses Rule on "Urgent and important" and then "Make a routine"
- **THEN** the rule editor opens with the actions "priority 1, due today" and the condition "priority 1, due today or overdue", and saving creates a rule without changing the column

#### Scenario: Term not carried over
- **WHEN** the filter's query is `@errand & search: "oat milk"` and the user converts it
- **THEN** the editor has the condition "label errand" and a line reading `search: "oat milk" cannot be used in a rule`
