## ADDED Requirements

### Requirement: Calendar colours
The person SHALL be able to choose the colour of each calendar a connection shows in Day and Week, in the connection's Calendars dialog: a palette hue, or the calendar service's own. The choice SHALL be stored with the connection on the server, SHALL be set through `PATCH /api/v1/calendar-sync/connections/{id}` with `calendar_colors` (calendar URL to `#rrggbb`, or `""` for the service's again), SHALL be listed in the connection's view, and SHALL win over the provider's colour on every sync cycle. A calendar the provider gives no colour SHALL be drawn in a palette colour picked from its address instead of grey. A colour that is not `#rrggbb`, or a URL that is not one of the connection's calendars, SHALL be answered 400 with nothing stored; a request without a session or token SHALL be answered 401.

#### Scenario: A colour that stays
- **WHEN** the person picks blue for the shown calendar "Family" whose service sends red
- **THEN** Family's events are blue in Day and Week, also after the next sync cycles

#### Scenario: Back to the service's
- **WHEN** the person chooses From the calendar for Family
- **THEN** Family is drawn red again after the next cycle

#### Scenario: Google calendars
- **WHEN** two Google calendars that the service sends without a colour are shown
- **THEN** each has a palette colour of its own

#### Scenario: Invalid colour
- **WHEN** a script PATCHes `calendar_colors` with `"blue"` for a calendar
- **THEN** the answer is 400 and no colour is stored

#### Scenario: Unauthenticated
- **WHEN** a request without credentials PATCHes `calendar_colors`
- **THEN** the answer is 401
