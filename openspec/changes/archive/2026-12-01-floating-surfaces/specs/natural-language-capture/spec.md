# Spec Delta

## ADDED Requirements

### Requirement: Floating pickers in quick add in a list
In quick add in a list on the web, the calendar of the calendar button SHALL open as a floating panel on the overlay surface, anchored under the button and kept inside the viewport, over the list rather than pushing it down. The quick add line SHALL count as inside the panel, so a press in its field or a move between its buttons keeps it open. A press outside the line and the panel, or the focus leaving both, SHALL close it, so it never covers the focused control; Escape anywhere in the line or the panel and the button SHALL close it too, and Escape inside the panel SHALL return the focus to the field. A pick SHALL keep it open, showing the picked day. The field SHALL keep the focus while the panel is used with a pointer, and the panel's controls SHALL come after the field's buttons in keyboard order. The suggestions opened by the Priority, Project and Label buttons SHALL open anchored to the button that opened them, for as long as they are the suggestions of the token that button started; suggestions for a token typed by hand SHALL open under the field. The phone's quick add sheet and the quick-add palette keep their pickers in place. The pickers write only the line, so they have no offline or convergence behaviour of their own.

#### Scenario: Calendar floats under its button
- **WHEN** the user types `Plan the trip` in Today's quick add and clicks the calendar button
- **THEN** the calendar opens on a floating surface under the button, the list below stays where it was, and the field keeps focus

#### Scenario: Tabbing out closes the calendar
- **WHEN** the calendar of a list's quick add is open and the user tabs past its last control
- **THEN** the calendar closes, so the control that receives the focus is not covered

#### Scenario: A press in the field keeps the calendar
- **WHEN** the calendar of a list's quick add is open and the user clicks in the field to fix a typo
- **THEN** the calendar stays open

#### Scenario: A press outside closes the calendar
- **WHEN** the calendar of a list's quick add is open and the user clicks on the page outside it
- **THEN** the calendar closes and the line keeps its text

#### Scenario: Priority next to the flag
- **WHEN** the user types `Call the bank` and clicks the Priority button
- **THEN** the levels open under the Priority button, and picking `p1` makes the line read `Call the bank p1`

#### Scenario: A typed token
- **WHEN** the user types `Buy primer #` in the line
- **THEN** the projects open under the field
