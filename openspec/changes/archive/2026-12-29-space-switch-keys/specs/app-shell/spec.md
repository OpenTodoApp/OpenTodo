## ADDED Requirements

### Requirement: Space switch keys and names
Every space of the sidebar's space switch SHALL have a key that opens its home: Tasks `g Shift+V` (the start view), Notes `g e`, Habits `g Shift+H`, Goals `g Shift+G` and People `g Shift+O`; a space's key SHALL do nothing while that space is off. The tooltip of each option of the switch, in the sidebar and in the icon rail, SHALL name the space and its key. The selected option SHALL show its name beside its icon only when the whole name fits; otherwise it SHALL show its icon alone with the selected background, and its name SHALL stay its accessible name and tooltip. The other options SHALL keep their 44 px width. This reads local state only and works offline.

#### Scenario: Key in the tooltip
- **WHEN** the user hovers the People option of the space switch
- **THEN** the tooltip reads "People" with G then Shift+O

#### Scenario: Five spaces in a narrow sidebar
- **WHEN** Tasks, Notes, Habits, Goals and People are on, the sidebar is 15 rem wide and People is selected
- **THEN** the People option shows its icon alone, highlighted, and no cut name such as "P"

#### Scenario: Key of a space that is off
- **WHEN** Goals is off and the user presses `g` then `Shift+G`
- **THEN** nothing opens
