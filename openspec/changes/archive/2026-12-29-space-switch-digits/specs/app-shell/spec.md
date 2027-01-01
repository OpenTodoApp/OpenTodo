## MODIFIED Requirements

### Requirement: Space switch keys and names
Every space of the sidebar's space switch SHALL have a key that opens its home: Tasks `g Shift+V` (the start view), Notes `g e`, Habits `g Shift+H`, Goals `g Shift+G` and People `g Shift+O`; a space's key SHALL do nothing while that space is off. Each option of the switch SHALL also be opened by `g` then its position among the spaces that are on, `g 1` for the first to `g 5` for the fifth; a position with no space SHALL do nothing, and turning a space off SHALL move the positions of the spaces after it. The tooltip of each option of the switch, in the sidebar and in the icon rail, SHALL name the space and its position key. While "Show shortcut hints" is on, each option SHALL show its position digit as a small keycap in its bottom end corner, without changing the switch's size; with hints off no digit SHALL be drawn. The selected option SHALL show its name beside its icon only when the whole name fits; otherwise it SHALL show its icon alone with the selected background, and its name SHALL stay its accessible name and tooltip. The other options SHALL keep their 44 px width. This reads local state only and works offline.

#### Scenario: Key in the tooltip
- **WHEN** Tasks, Notes, Habits, Goals and People are on and the user hovers the People option of the space switch
- **THEN** the tooltip reads "People" with G then 5

#### Scenario: Digits while hints are on
- **WHEN** "Show shortcut hints" is on and Tasks, Notes and Habits are on
- **THEN** the switch shows 1, 2 and 3 in the corners of Tasks, Notes and Habits, and is as tall as with hints off

#### Scenario: A position key
- **WHEN** Tasks, Notes and People are on and the user presses `g` then `3`
- **THEN** People opens and the sidebar shows the People space

#### Scenario: A position with no space
- **WHEN** three spaces are on and the user presses `g` then `5`
- **THEN** nothing opens

#### Scenario: Five spaces in a narrow sidebar
- **WHEN** Tasks, Notes, Habits, Goals and People are on, the sidebar is 15 rem wide and People is selected
- **THEN** the People option shows its icon alone, highlighted, and no cut name such as "P"

#### Scenario: Key of a space that is off
- **WHEN** Goals is off and the user presses `g` then `Shift+G`
- **THEN** nothing opens
