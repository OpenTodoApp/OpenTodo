## MODIFIED Requirements

### Requirement: Colour by
The Calendar's overflow menu SHALL offer Colour by with Project (default), Label and Priority, applying to Day, Week, Month and Plan, stored per device and never synced. With Project, a habit that has its own colour SHALL take that colour, in its block and its projections, and otherwise its project's hue. With Label, a task SHALL take the hue of the first of its labels, in the user's label order, whose colour is not the default grey, else the neutral hue; with Priority, priorities 1 to 3 SHALL take the priority hues and priority 4 the neutral hue. The fill, edge, contrast, dimming and selection rules of task blocks SHALL apply unchanged to the chosen hue. Event blocks and frame bands SHALL keep their own look. A missing or unknown stored value SHALL read as Project.

#### Scenario: Colour by label
- **WHEN** the user chooses Colour by Label and a task carries "errand" (orange) and "call" (blue), with "call" first in the label order
- **THEN** its block is drawn in the blue hue, and a task without labels in the neutral hue

#### Scenario: Colour by priority
- **WHEN** the user chooses Colour by Priority
- **THEN** priority 1 blocks take the priority-1 hue and priority 4 blocks the neutral hue, each with a 3:1 edge against the grid in light and dark

#### Scenario: Per device
- **WHEN** the laptop colours by label
- **THEN** the phone's calendar still colours by project

#### Scenario: A habit in its own colour
- **WHEN** the habit "Stretch" in the project "Home" (green) has the colour violet and the Calendar colours by project
- **THEN** its block and its projected days are drawn in the violet hue, while the other tasks of "Home" stay green
