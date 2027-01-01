## MODIFIED Requirements

### Requirement: Events drawn in Day and Week
The Day and Week views SHALL draw each timed occurrence as a block between its start and end in the viewer's zone, and each all-day or multi-day occurrence as a chip in the all-day row, on each day it covers. An event block SHALL be told apart from a task block by its shape, never by colour alone: it SHALL use the surface as its fill with a 1 px outline in its calendar's colour meeting 3:1 against the surface, its summary in the strong text tone, and no completion circle, while task blocks use a hue fill and begin with their completion circle. A block SHALL show the summary and, on hover or focus, the time, location and calendar name. A free (transparent) occurrence SHALL be drawn as a dashed outline in the muted tone only. The all-day row SHALL show at most three chips and rows per day; a day with more SHALL show the first three and a "+N more" control that expands that day's row on this device, remembered per device and never synced.

#### Scenario: Meeting next to a task
- **WHEN** a "Team sync" event runs 10:00 to 11:00 and a task block sits at 10:30
- **THEN** both are drawn side by side with the overlap marker, the event as an outline in its calendar's colour on the surface, the task with its project's hue fill and its completion circle

#### Scenario: Told apart without colour
- **WHEN** a task of a green project and an event of a green calendar sit side by side
- **THEN** a viewer who cannot see the colour still tells them apart by the circle and fill of the task against the empty outline of the event

#### Scenario: All-day event
- **WHEN** a subscription holds a two-day all-day "Offsite" event
- **THEN** an "Offsite" chip appears in the all-day row of both days and nothing is added to the grid or the planned total

#### Scenario: Crowded all-day strip
- **WHEN** a day holds five all-day events
- **THEN** its row shows three chips and "+2 more", activating it shows all five on this device until collapsed, and the other days are unchanged

#### Scenario: Free events
- **WHEN** an occurrence is marked transparent (free) in its source
- **THEN** its block is drawn as a dashed outline only, so a free slot still reads as free

#### Scenario: Event across midnight
- **WHEN** an event runs from 22:00 to 02:00 the next day
- **THEN** it is drawn from 22:00 to the end of the first day and from 00:00 to 02:00 on the next
