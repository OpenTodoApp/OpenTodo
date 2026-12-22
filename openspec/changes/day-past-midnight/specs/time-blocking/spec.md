## MODIFIED Requirements

### Requirement: Grid preferences
Start hour, end hour, day length and "Count meetings in capacity" SHALL be per-device preferences editable in Settings › Calendar, with defaults that need no setup (the option off), and SHALL not be synced. The start hour SHALL range from the user's day start to 23:00, and the end hour from one hour after the start hour to 24:00 plus the day start, shown as `03:00 +1` past midnight. The height of an hour in the Day and Week grid SHALL be a per-device preference too, set by zooming the grid (see "Zoom the time grid"), 48 px by default. The option SHALL be shown only while the device knows at least one subscribed or connected calendar; a stored value SHALL be kept while it is hidden. A missing or invalid stored value SHALL read as its default, and a stored value that the day start puts out of range SHALL be kept and drawn clamped.

#### Scenario: Change day length
- **WHEN** the user sets the day length to 6 hours in Settings
- **THEN** capacity markers on this device use 6 hours and other devices are unaffected

#### Scenario: Turn meetings on for this device
- **WHEN** the user turns on "Count meetings in capacity" on the laptop
- **THEN** the laptop's Day, Week and Month count busy event minutes and the phone's do not

#### Scenario: No calendar, no option
- **WHEN** the device knows no subscribed or connected calendar
- **THEN** Settings › Calendar shows no "Count meetings in capacity" row and capacity counts tasks only

#### Scenario: Default day start keeps today's choices
- **WHEN** the day start is `00:00`
- **THEN** the grid start offers 00:00 to 23:00 and the grid end 01:00 to 24:00, as before

#### Scenario: A night owl's grid end
- **WHEN** the day start is `05:00` and the user opens the Grid ends list
- **THEN** it offers up to `05:00 +1` and choosing `03:00 +1` saves the end hour 27 on this device only

## ADDED Requirements

### Requirement: Day columns follow the day start
The Day and Week grids SHALL draw each column from the day start of its date to the day start of the next date, so a timed task or event whose time is before the day start SHALL be drawn at the end of the previous date's column, after 24:00. Stored dates and times SHALL not change, an all-day task SHALL stay in its own date's column, and with a day start of `00:00` the grid SHALL be drawn as before. Placing, dragging and resizing a block in the part after midnight SHALL write the stored date and time of that moment.

#### Scenario: A task after midnight
- **WHEN** the day start is `05:00` and a task is due 2026-10-15 at 01:00
- **THEN** it is drawn at the bottom of the 2026-10-14 column and its stored due is still 2026-10-15 at 01:00

#### Scenario: Dropped after midnight
- **WHEN** the day start is `05:00` and the user drops a task on the 2026-10-14 column at its `01:00 +1` line
- **THEN** the task's due becomes 2026-10-15 at 01:00

#### Scenario: Default day start
- **WHEN** the day start is `00:00` and a task is due 2026-10-15 at 01:00
- **THEN** it is drawn in the 2026-10-15 column

### Requirement: Re-plan past midnight
Re-plan SHALL treat the time from midnight to the day start as the end of the logical today: "now" SHALL count minutes from the day start of the logical today, and the proposal SHALL pack up to the grid end hour even when it is past 24:00. Tasks and busy events after midnight SHALL be busy in the same way as before it.

#### Scenario: Room after midnight
- **WHEN** the day start is `05:00`, the grid ends at `03:00 +1`, it is 23:00 and two 60-minute blocks are missed
- **THEN** the first is proposed at 23:00 and the second at 00:00 of the next date, both inside the logical today

#### Scenario: A late meeting
- **WHEN** a busy event runs 00:30 to 01:30 and the grid ends at `03:00 +1`
- **THEN** no block is proposed between 00:30 and 01:30
