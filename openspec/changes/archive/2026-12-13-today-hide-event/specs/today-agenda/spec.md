## MODIFIED Requirements

### Requirement: Today's agenda
With the option on, Today SHALL show a read-only agenda of the logical today's events from the user's enabled subscriptions, after the quick add and before the list's first group, scrolling with the list. It SHALL list the all-day and multi-day events covering today first, as chips, then the timed events in start order, one row each with the time range in the viewer's zone, the summary, the calendar's colour dot and the location when set; an event crossing midnight SHALL show the part inside today. A busy event SHALL use the calendar's event shape (sunken fill, hatched edge, calendar dot) and a free event the calendar's dashed outline. A timed event that ended at or before the current minute SHALL be dimmed by mixing, never by opacity, and the dimming SHALL follow the clock. Activating an event with a click, Enter or Space SHALL open the same read-only details popover as in Day and Week, and Escape SHALL close it; nothing in the agenda moves, edits or completes an event. On a day without events, no agenda and no empty block SHALL be shown. The per-device "Calendars" toggle of Day and Week SHALL not affect the agenda; events of disabled subscriptions SHALL never show. The agenda writes nothing to the op log; an event hidden from Today on this device is left out (see "Hide an event from Today").

#### Scenario: A morning with meetings
- **WHEN** today holds the all-day "Conference", a "Standup" from 09:00 to 09:15 and a free "Focus time" from 14:00 to 16:00 at "Room 2", and it is 10:00
- **THEN** the agenda shows the "Conference" chip, then "Standup" dimmed, then "Focus time" as a dashed outline with "Room 2", in that order, before Today's first task

#### Scenario: Details
- **WHEN** the user tabs to "Standup" in the agenda and presses Enter
- **THEN** the popover shows its summary, time and calendar name as in the Week view, and Escape closes it

#### Scenario: A quiet day
- **WHEN** the option is on and no subscribed calendar has an event today
- **THEN** Today shows its quick add followed directly by its list, with no agenda

#### Scenario: Hidden on the calendar grid
- **WHEN** the option is on and the user turned the Week's "Calendars" toggle off on this device
- **THEN** Today still shows today's events

#### Scenario: Disabled calendar
- **WHEN** the user disables the subscription "Family" in Settings
- **THEN** none of its events shows in Today's agenda

## ADDED Requirements

### Requirement: Hide an event from Today
The details popover of an event in Today's agenda SHALL offer **Hide from Today**; when the device's cached events hold another event of the same calendar and UID, it SHALL offer **Hide this one** and **Hide all in this series** instead. Hiding SHALL remove the event (or every event of the series, on every day) from Today's agenda at once, and SHALL show a toast "Hidden from Today" with **Undo**, which brings back what that hide removed. While any event is hidden and the option is on, Today's **More actions** menu SHALL offer **Show hidden events**, which brings every hidden event back. A hidden event SHALL still show in Day, Week, Month, the Plan, Upcoming's agenda and the sidebar's schedule, and SHALL still count as busy wherever events count. The hidden list SHALL be kept on this device only, in its local store: it is not synced, not written to the op log, works offline, and is the same after a reload; another device keeps its own. A hidden single event SHALL be forgotten once its day has passed. A stored list that cannot be read SHALL read as nothing hidden.

#### Scenario: Hide an out-of-office
- **WHEN** Today's agenda shows a colleague's "Out of office" and the user opens it and chooses Hide from Today
- **THEN** the agenda no longer shows it, a toast offers Undo, and the Week view still shows it

#### Scenario: Hide a recurring all-hands
- **WHEN** the user opens "All-hands", which also occurs next week, and chooses Hide all in this series
- **THEN** Today shows no "All-hands" today or next week

#### Scenario: Bring them back
- **WHEN** events are hidden and the user chooses Show hidden events in Today's menu
- **THEN** every hidden event shows in Today's agenda again

#### Scenario: Offline, one device
- **WHEN** the user hides an event on the laptop while offline, then opens Today on the phone
- **THEN** the laptop leaves it out at once and the phone still shows it
