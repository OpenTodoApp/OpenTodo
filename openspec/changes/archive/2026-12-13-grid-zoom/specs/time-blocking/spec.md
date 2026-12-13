## MODIFIED Requirements

### Requirement: Grid preferences
Start hour, end hour, day length and "Count meetings in capacity" SHALL be per-device preferences editable in Settings › Calendar, with defaults that need no setup (the option off), and SHALL not be synced. The height of an hour in the Day and Week grid SHALL be a per-device preference too, set by zooming the grid (see "Zoom the time grid"), 48 px by default. The option SHALL be shown only while the device knows at least one subscribed or connected calendar; a stored value SHALL be kept while it is hidden. A missing or invalid stored value SHALL read as its default.

#### Scenario: Change day length
- **WHEN** the user sets the day length to 6 hours in Settings
- **THEN** capacity markers on this device use 6 hours and other devices are unaffected

#### Scenario: Turn meetings on for this device
- **WHEN** the user turns on "Count meetings in capacity" on the laptop
- **THEN** the laptop's Day, Week and Month count busy event minutes and the phone's do not

#### Scenario: No calendar, no option
- **WHEN** the device knows no subscribed or connected calendar
- **THEN** Settings › Calendar shows no "Count meetings in capacity" row and capacity counts tasks only

## ADDED Requirements

### Requirement: Zoom the time grid
In Day and Week, wherever the time grid is shown, holding Ctrl (⌘ on a Mac) while scrolling over the grid SHALL make an hour taller or shorter instead of zooming the page, and a trackpad pinch over the grid and a two-finger pinch on a touch screen SHALL do the same; a scroll without the key and a one-finger pan SHALL scroll as before. The time under the pointer, or between the fingers, SHALL stay in place while zooming. An hour SHALL be between 24 px and 192 px tall. The grid's ⋯ menu SHALL offer **Zoom in** and **Zoom out**, which zoom about the middle of the view, stay open to be pressed again, and are disabled at the bounds. Blocks, slots, frames, the hour labels, adding with the pointer, dragging and resizing SHALL follow the zoom. The height SHALL be kept on this device across reloads (see "Grid preferences") and SHALL NOT be synced or written to the op log, so zooming works offline and other devices keep their own.

#### Scenario: Zoom with the wheel
- **WHEN** the user holds Ctrl and scrolls up over the Day grid with the pointer at 14:00
- **THEN** hours grow taller, 14:00 stays under the pointer, and the rest of the page keeps its size

#### Scenario: Pinch on a phone
- **WHEN** the user spreads two fingers on the Day grid on a phone
- **THEN** hours grow taller about the point between the fingers, up to 192 px an hour

#### Scenario: Without a gesture
- **WHEN** a keyboard user opens the ⋯ menu of the Week grid and activates Zoom out twice
- **THEN** hours get shorter twice, and Zoom out is disabled once an hour is 24 px

#### Scenario: Per device
- **WHEN** the user zooms the grid on the laptop and reloads, then opens Day on the phone
- **THEN** the laptop keeps its zoom and the phone shows its own
