# Spec Delta

## ADDED Requirements

### Requirement: Floating surfaces
Every menu, popover, picker, suggestion list and sheet SHALL be drawn on the overlay surface: the popover fill, the strong edge, the popover radius and the third elevation. No screen SHALL draw a floating list with its own fill, edge, radius or shadow. Each elevation above the first SHALL be a close and a far shadow whose colour is a theme token, so it reads on the light and on the dark canvas. A row of a floating list (a menu item, a suggestion, a picker option) SHALL be 32 px tall with a fine pointer and keep at least its touch height on a coarse one; a shortcut hint SHALL not make a row taller than its neighbours, and the active option SHALL use the selected surface in every list. A non-modal panel anchored to a control SHALL follow the same placement rules as a popover (next to its trigger, flipped and shifted to stay inside the viewport and clear of the safe areas), close on a press outside it and its trigger but not on a press inside an overlay opened above it, and leave the focus where it is. These are interface rules only: nothing is stored, so they have no offline or convergence behaviour.

#### Scenario: A menu in dark mode
- **WHEN** a user opens a row's More menu in dark mode
- **THEN** the menu is drawn on the popover surface with the strong edge and a visible two-layer shadow, and its items are 32 px tall with a mouse

#### Scenario: A shortcut hint keeps the row height
- **WHEN** a menu shows "Complete" with the shortcut `c` and "Add to focus" without one
- **THEN** both rows are the same height

#### Scenario: A hand-made floating list
- **WHEN** the note search shows its suggestions
- **THEN** they are drawn on the overlay surface like any menu

#### Scenario: A press outside an anchored panel
- **WHEN** a non-modal anchored panel is open and the user presses on the page outside it and its trigger
- **THEN** the panel closes and the focus stays where it was

### Requirement: Scrollbars of floating lists
Floating surfaces, sheets, menus and listboxes SHALL scroll with a thin scrollbar in the theme's control edge, in light and dark, set with standard CSS properties only, so a platform that draws overlay scrollbars keeps them; under forced colours the system's scrollbar colours SHALL apply. The document's colour scheme SHALL follow the chosen theme, so native scrollbars and controls are dark under a dark theme chosen on a light system. These are interface rules only: nothing is stored, so they have no offline or convergence behaviour.

#### Scenario: Dark theme on a light system
- **WHEN** a user picks the dark theme on a system set to light and opens a long label list
- **THEN** the list's scrollbar is thin and dark-themed

#### Scenario: Forced colours
- **WHEN** forced colours are active and a long project list scrolls
- **THEN** the scrollbar uses the system's colours
