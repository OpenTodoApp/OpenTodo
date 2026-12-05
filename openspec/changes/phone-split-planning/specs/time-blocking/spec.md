## MODIFIED Requirements

### Requirement: Tap to place from the planning list
Where the panel slot would cover the calendar (below 900 px) and the view shows a time grid (the Day, or the Week while it shows its grid), the open planning list SHALL share the page with the calendar instead of covering it: under the calendar's header, which stays at the top with its row of controls, the list SHALL take one half and the grid the other, the list above the grid in portrait and at its start side in landscape. Its source picker, its Close and Escape SHALL work as in the panel, and Close SHALL give the calendar the whole page. Tapping a task in the list SHALL start the same placement as `s`, keep the list on screen, and show a bar at the bottom of the calendar with the task's title and Cancel, announced as a status. A tap on an empty time of a day column SHALL then place the task at that quarter hour as one undoable change, and focus SHALL move to the next task in the list. A tap on another list task during a placement SHALL place that task instead. Cancel or Escape SHALL end the placement without a change, with focus back on that task. While the bar shows, the header SHALL NOT repeat the placement's status. The keys of the placement SHALL keep working during it. Holding a list task on a touch screen and moving it onto a time or a day's Unscheduled lane SHALL plan it there as one undoable change, as a drag does from 900 px; moving before the hold completes SHALL scroll the list. On a touch screen a list task SHALL be at least 44 px tall and a hold SHALL not select its text. The Month, the Plan and the Week below 640 px SHALL keep the list over the calendar. From 900 px a tap on a list task SHALL behave as before. A placement is an ordinary change of the task's due: it works offline and converges like any other edit.

#### Scenario: The list and the Day share a phone screen
- **WHEN** on a 390 by 844 px screen the user opens Plan from a list in the Day
- **THEN** the Day's title and row of controls stay at the top, the list fills the upper half of the rest and the hours the lower half

#### Scenario: Plan a task with two taps on a phone
- **WHEN** on a 390 px screen the user opens Plan from a list in the Day, taps "Call the plumber" and then taps 14:30 in the day
- **THEN** the task is due today at 14:30 with Undo offered, the planning list stayed on screen throughout, and focus is on the next task in it

#### Scenario: Cancel a tap placement
- **WHEN** the user taps a task in the planning list on a phone and then Cancel
- **THEN** nothing changes and focus is back on that task in the list

#### Scenario: A tap on a block does not place
- **WHEN** during a tap placement the user taps an existing event in the day
- **THEN** the task is not placed and the bar stays

#### Scenario: Drag from the list on a phone
- **WHEN** on a phone the user holds "Renew passport" in the planning list until it lifts and moves it onto 10:00 in the Day
- **THEN** the task is due that day at 10:00 with Undo offered, and the list stays open

#### Scenario: The Month keeps the list over the calendar
- **WHEN** the planning list is open in the Day on a 390 px screen and the user switches to Month
- **THEN** the list covers the Month as before, and switching back to Day puts it in its half again

#### Scenario: Wide screens keep drag and drop
- **WHEN** on a 1280 px screen the user taps a task in the planning list
- **THEN** no placement starts and dragging it onto a time still plans it
