# Spec Delta

## ADDED Requirements

### Requirement: Device calendars for the web app
The iOS shell SHALL list the bridge capability `device-calendars` and answer the page's `readDeviceCalendars` in the call. The answer SHALL carry the Calendar access status, the id of the device's calendar store, the calendars iOS lets the app read (id, title, colour and the account they belong to) and the occurrences of the asked calendars in the asked range, with recurrences expanded by iOS. The shell SHALL ask iOS for full Calendar access only when the page asks with `requestAccess` and iOS has not decided yet, so the prompt appears after the person chooses to add calendars and never at launch, in a background run or for a page of another origin. It SHALL answer pages of other origins with no data. While the page is loaded, the shell SHALL send `device-calendars-changed` within 5 seconds after iOS reports a change to the calendar store, at most once per 5 seconds. The shell SHALL make no decision about which events leave the phone and SHALL call no server: it hands over what iOS gives, and the web app chooses, removes details for busy only and uploads. This requirement writes no synced data; the shell keeps no copy of calendar data. Offline, the read still answers, and uploads wait for the connection as `device-calendars` defines.

#### Scenario: First time adding calendars
- **WHEN** the person chooses "Add calendars from this iPhone" in Settings for the first time and allows full access
- **THEN** iOS asks once, and the dialog lists the iPhone's calendars grouped by account

#### Scenario: No prompt at launch or in the background
- **WHEN** the app starts, or runs in the background, and Calendar access was never decided
- **THEN** iOS shows no Calendar prompt and the read reports `notDetermined` with no calendars

#### Scenario: Access refused
- **WHEN** the person refuses the prompt, or allowed write-only access earlier
- **THEN** the read reports `denied` or `writeOnly` with no calendars, and the dialog explains where to allow full access in iPhone Settings

#### Scenario: A meeting is moved in the Calendar app
- **WHEN** the person moves a meeting in the Calendar app and returns to OpenTodo
- **THEN** the shell sends `device-calendars-changed`, and the page reads and uploads again

#### Scenario: Repeating event expanded by iOS
- **WHEN** an asked calendar holds a weekly meeting with one moved occurrence
- **THEN** the read returns one occurrence per week in the range, the moved one at its new time

#### Scenario: Older shell
- **WHEN** the web app runs in a shell that does not list `device-calendars`
- **THEN** it does not offer "Add calendars from this iPhone" and never calls `readDeviceCalendars`
