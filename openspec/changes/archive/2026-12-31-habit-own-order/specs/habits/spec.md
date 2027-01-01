## ADDED Requirements

### Requirement: Own order within a part of the day
While Habits is on, a person SHALL be able to put their open habits in their own order within each part of the day (Morning, Afternoon, This Evening, Any time). The order SHALL be personal, stored with the person's settings as the ordered list of the habits placed by hand, and moving a habit SHALL never change its project, its position in the project, its part of the day or its time. Within a part of the day the habits placed by hand SHALL come first, in the stored order, then the others by Remind me time, then title, as before any move; a new habit SHALL come after the placed ones. The Habits screen (the week board, the rows and the phone screen), the Habits sidebar and Today's habit pills SHALL follow this order. A habit SHALL move one place with Move up and Move down in its menu and in the phone's hold sheet, with Alt+Up and Alt+Down on its focused row, and by dragging its row with a mouse within its part of the day; it SHALL not move into another part of the day this way, and Move up SHALL not be offered on the first habit of a part nor Move down on the last. Each move SHALL show "Order changed" with Undo, which restores the previous order. The order SHALL be one value written as one operation, applied locally first so it works offline, reaching the person's other devices after sync; concurrent moves on two devices SHALL converge to the newer whole order, with no habit listed twice or lost. The stored list SHALL hold at most 500 habit ids; ids of habits that are deleted or unknown SHALL be dropped at the next move.

#### Scenario: Read before Run
- **WHEN** Morning lists "Run" (Remind me 07:00) then "Read" (08:00) and the person chooses Move up in Read's menu
- **THEN** Morning lists Read then Run, on the Habits screen, the sidebar and Today's pills, also after a reload and on the person's other devices after sync, and both habits keep their times

#### Scenario: Keyboard
- **WHEN** the person focuses Run's row on the Habits screen and presses Alt+Down
- **THEN** Run moves one place down within its part of the day and keeps the focus

#### Scenario: Not across parts
- **WHEN** Read is the last habit of Morning
- **THEN** its menu offers no Move down, Alt+Down does nothing, and a drag onto an Afternoon row does not move it

#### Scenario: A new habit
- **WHEN** the person has put Read above Run and then creates "Stretch" in Morning at 06:00
- **THEN** Morning lists Read, Run, then Stretch

#### Scenario: Undo
- **WHEN** the person moves Read up and chooses Undo on "Order changed"
- **THEN** Morning lists Run then Read again

#### Scenario: Offline
- **WHEN** the device is offline and the person moves a habit
- **THEN** the new order shows at once and reaches the other devices on the next sync
