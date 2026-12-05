# native-surfaces Specification

## Purpose
Defines native surfaces: screens and watch views that the Android and iOS apps draw natively from views the web app computes. It covers the guarantees every such surface keeps: one engine, intents only, a web fallback, the account's theme and accessibility, encrypted accounts, device checks and promotion to default.

## Requirements

### Requirement: Native rows and controls look like the phone's
A native surface SHALL draw tasks, groups, empty lists, sheets, page headers, the undo message and pull to sync as the phone screens do: the same row anatomy (the priority circle in the priority's colour with P1 and P2 filled, the title on up to two lines, the details line with the overdue tone, at least 44 points of height), the same group headers and their actions, the same card radius, the same clear-then-frosted page header with the accent light behind the title, the same press feedback that waits 60 ms and never shows during a scroll, and the same haptic kinds. Completing a task SHALL fill the circle with the phone's motion and haptic, and without movement under reduced motion. The texts, colours as theme roles and accessible names SHALL come from the view. This is presentation only and changes no data.

#### Scenario: Side by side
- **WHEN** the same Today is drawn by the native surface and by the phone screen at the same width, theme and text size
- **THEN** each row shows the same circle colour and fill, the same title lines, the same details and the same group headers

#### Scenario: Largest text size
- **WHEN** the device uses the largest accessibility text size
- **THEN** each row grows to fit its title and details, nothing is cut off, and every control stays reachable

### Requirement: The account's theme reaches native code
A native surface SHALL draw with the colour roles of the account's current theme for the current light or dark side, as the web app resolves them (including colours adapted for contrast), with the account's typeface. The app SHALL keep the last theme it received, so a cold start draws in it before the web app is ready, and SHALL use OpenTodo Light and Dark when it has never received one. A theme chosen on any device SHALL reach the surface after the next sync, offline included once synced. The theme is a copy of an already-synced preference and adds no data.

#### Scenario: A user theme
- **WHEN** the person made their own theme in the editor on the laptop and chose it, and the phone syncs
- **THEN** the native surfaces draw in that theme's colours, like the web screens

#### Scenario: Cold start
- **WHEN** the app starts with Gruvbox Dark chosen and the web app has not loaded yet
- **THEN** the first native frame is drawn in Gruvbox Dark, not in the default theme
