## MODIFIED Requirements

### Requirement: Today's focus on Today
Today SHALL list today's focus first, as a group "Today’s focus", in the stored order (in Bento style the order of the chosen Bento order), and a task in it SHALL not be listed again in Today's other groups. The group SHALL hold only live open tasks and SHALL be absent while the focus is empty. A repeating task or habit whose occurrence was completed, checked in or skipped today SHALL count as done for the focus: it leaves the group, and the day's summary counts it among the focus done, although its series stays open with its next date. In Today, `f` SHALL put the selected task in today's focus or take it out, by the rules of the focus style (three tasks, or a Bento slot by estimate, opening the slot picker for an unestimated task), with a toast and Undo; quick presses SHALL each act on the focus the press before wrote. While the day was closed the night before with a line for tomorrow, Today's header SHALL show "Yesterday’s line" with that line until the day is closed again. Today's count, its sidebar count and the icon badge SHALL not change with the focus. The focus is the user's `review` row: written offline, converging per field by last-writer-wins and synced to the user's own devices only.

#### Scenario: Pin with f
- **WHEN** Three tasks is the style and the user selects "Water the plants" in Today and presses `f`
- **THEN** "Water the plants" moves into "Today’s focus" at the top of Today, the toast offers Undo, and pressing `f` on it again takes it out

#### Scenario: Bento on Today
- **WHEN** Bento is the style and the user presses `f` on a 2-hour, a 45-minute and a 20-minute task in turn
- **THEN** they fill Large, Medium and Small, and Today lists them first as Large, Medium, Small

#### Scenario: Yesterday's line
- **WHEN** the user closed yesterday with the line "Start with the invoice"
- **THEN** Today's header shows "Yesterday’s line" and “Start with the invoice” until today is closed

#### Scenario: Pinned on another device
- **WHEN** the phone, offline, puts a task in today's focus and later syncs
- **THEN** the laptop's Today lists it under "Today’s focus" without a reload

#### Scenario: A habit checked in from the strip
- **WHEN** the habit "Stretch" (every 3 days) is in today's focus and the user checks it in from Today's Habits strip
- **THEN** "Stretch" leaves "Today’s focus", and no row is left whose checkbox would roll the series forward again
