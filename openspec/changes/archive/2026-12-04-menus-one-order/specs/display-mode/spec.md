# Spec Delta

## MODIFIED Requirements

### Requirement: Entering and leaving display mode
"Show on a display" SHALL be offered as an item of the Today and Upcoming header menus (the overflow menu, never a header button of its own), in a project's header menu and in a saved view's menu, opening the matching display route with default options; the item says what it opens, so it is not read as the page's "Display options" beside it. Every display SHALL have a small Exit control of at least 44×44 px that returns to the same view in the normal app, and an option to make this display the device's start view.

#### Scenario: From a project
- **WHEN** the user chooses "Show on a display" from a project's header menu
- **THEN** `/display/project/<id>` opens

#### Scenario: Exit by touch
- **WHEN** the user taps Exit on a project display
- **THEN** the normal project view opens

#### Scenario: From Today
- **WHEN** the user opens the "More actions" menu of Today's header on a 1280 px screen and chooses "Show on a display"
- **THEN** `/display/today` opens, and the header shows no Display mode button of its own
