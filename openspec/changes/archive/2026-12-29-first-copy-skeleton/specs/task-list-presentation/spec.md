## MODIFIED Requirements

### Requirement: Skeleton loading
While a list, the panel or a settings page waits for local data, it SHALL show skeleton rows in the row's shape, never a spinner or a "Loading…" sentence; the skeleton SHALL be replaced in place. On a device whose local store held no tasks and had never synced when the app started, the tasks SHALL count as not yet read until that device's first copy of the account ends (the last page of its first sync), while sync runs; offline or when sync stops with an error, the screen SHALL show what the device has. A screen SHALL draw what depends on its local data only once that data has been read, never an empty state, empty groups, a header that is replaced, or a sidebar group that opens and then folds first: a list, a project and Statistics draw nothing below the shell until then, and the Plan, Projects and Updates show their skeleton. The calendar's Day, Week and Month SHALL keep their grid's frame (the weekday header, the cells, the hour lines) while the tasks are read and leave out what would read as an empty day: a day's load ("0m / 8h"), the Unscheduled lane's word, slots ("0 of 0 done") and "Nothing planned.", keeping their room so nothing moves when the tasks arrive. A settings section whose cards ask the server SHALL draw its cards together once each has its first answer, waiting at most 600 ms, so a card that grows with its answer does not push the cards below it. On these screens the audit's layout shift (M12) SHALL stay at or below 0.1 at every width.

#### Scenario: Cold start
- **WHEN** the app opens before the local database has answered
- **THEN** the content column shows skeleton rows that are replaced by tasks without a layout jump

#### Scenario: Project opens with its tasks
- **WHEN** a project with three sections opens on a phone before the local database has answered
- **THEN** the sections appear with their tasks in one step, without first showing empty sections or "This project has no open tasks"

#### Scenario: Subtitle arrives on a phone
- **WHEN** the Inbox opens at 360 px with planned tasks without a project
- **THEN** the Inbox's own tasks appear in one step, and nothing appears under the title or after the list later

#### Scenario: Settings cards answer at different times
- **WHEN** Settings → Integrations opens and the app passwords answer 200 ms after the calendar feeds
- **THEN** the section's cards appear together when the last first answer arrives, and after 600 ms they appear in any case

#### Scenario: Later reloads do not hide the page
- **WHEN** the user creates an app password and the list reloads
- **THEN** the section stays visible while it reloads

#### Scenario: The calendar opens with its tasks
- **WHEN** the Day, the Week or the Month opens before the local database has answered
- **THEN** the grid's frame is drawn at once without load figures, slots, the lane's word or "Nothing planned.", and the tasks and figures then appear in place without moving the grid

#### Scenario: First copy on a new device
- **WHEN** a person signs in on a device that held nothing and the Plan opens before the first sync has brought the tasks
- **THEN** the Plan shows its skeleton until the first copy ends, then the days with their tasks in one step, never "Nothing planned" first
