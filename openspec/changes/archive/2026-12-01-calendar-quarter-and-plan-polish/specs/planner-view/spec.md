## MODIFIED Requirements

### Requirement: Capacity bar per day
Each column header SHALL show the day's date and its planned total against the device's day length on one line, with a capacity bar under them, summing three sources: the estimates of the day's open tasks, the minutes of the day's busy subscribed calendar events, and the estimates of projected occurrences of recurring tasks. Tasks and projections without an estimate SHALL count as zero and be reported. The `/ <day length>` part MAY be left out where the column is too narrow for it. A day with nothing estimated SHALL show its empty bar and no total. The bar's track SHALL be the day length, its end marked by a quiet tick. Each of the bar's segments SHALL be drawn like the rows it counts, so the three are told apart without hue: tasks a solid fill, calendar events the neutral hatch of an event row, repeating occurrences a lighter fill. When the sum exceeds the day length the bar SHALL rescale to the sum, move the tick in the danger tone to where the day length ends, and show the total in the danger tone. Hovering the bar or the total SHALL show a legend with one line per segment beside its swatch, then the unestimated count and the tasks hidden by the filter ("Nothing estimated against a 8h day" when there is no segment). Resting the keyboard on a day for a moment SHALL show the same legend above the day, as the day's description; Escape SHALL then close only the legend. This calculation SHALL run on local data offline and SHALL reflect converged task rows after sync.

#### Scenario: Three sources on one day
- **WHEN** a day has open tasks estimated at 2 h 50, a 10:00 to 11:30 meeting from a subscribed calendar, a projected weekly task estimated at 45 minutes and five unestimated tasks, with an 8-hour day length
- **THEN** the header reads `5h 5m / 8h` beside the date, the bar has a solid, a hatched and a lighter segment, and its legend reads "2h 50m of tasks", "1h 30m in calendar events", "45m repeating" and "5 tasks without estimate", each segment line with its swatch

#### Scenario: Over capacity
- **WHEN** a day's three sources total 9 hours with an 8-hour day length
- **THEN** the header shows `9h / 8h` in the danger tone, the bar is full with the danger tick at eight ninths of its length, the legend starts with "Over capacity.", and the state is announced to assistive technology

#### Scenario: An empty day
- **WHEN** a day in the span has nothing estimated
- **THEN** its column shows the date and an empty bar, and no `0m / 8h`

#### Scenario: The legend by keyboard
- **WHEN** the user moves to a day using the arrow keys and stays there for about 400 ms
- **THEN** that day's legend opens above the day and is the focused day's description, and it closes when focus leaves the day; moving on before then opens none

#### Scenario: Escape closes the legend first
- **WHEN** a task is selected, the legend of the focused day is open and the user presses Escape twice
- **THEN** the first press closes only the legend and the second clears the selection

#### Scenario: Completing a task
- **WHEN** a task listed in a column is completed
- **THEN** the day's total decreases by its estimate; its row leaves the column when Show completed tasks is off, or stays with a struck-through title when it is on

#### Scenario: Completed work does not add future work
- **WHEN** Show completed tasks is on and the span contains a completed recurring occurrence
- **THEN** its stored row is visible, but contributes neither estimated nor unestimated remaining work and does not produce recurring projections
