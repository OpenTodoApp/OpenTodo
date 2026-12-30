# people Specification (delta)

## ADDED Requirements

### Requirement: The list of people
Each person in the list SHALL show under their name when the user was last in touch with them and one of their circles, the one whose rhythm counts for them or else their first; a person with neither SHALL show the name alone. While they are paused the row SHALL say until when in place of the circle. The time SHALL be marked when the person is due and only then. From nine people on the user SHALL be able to order the list by name, by who has been quiet the longest, or by whose date comes next, and the device SHALL remember it. In the last two orders those without a day in touch or without a date SHALL come last, by name, the pinned SHALL stand in the list, and by next date each row SHALL name that date.

#### Scenario: Over the rhythm
- **WHEN** Marta is in Close friends, every month, and was last in touch six weeks ago
- **THEN** her row says "6 weeks ago · Close friends" with the time marked

#### Scenario: No rhythm
- **WHEN** Tom has no rhythm and was last in touch two years ago
- **THEN** his row says so and nothing is marked

#### Scenario: Longest silence
- **WHEN** the user orders by longest silence and comes back the next day
- **THEN** who was in touch longest ago is first, pinned or not, and those never marked are last

### Requirement: In touch from the list
From a person's row the user SHALL be able to say they were in touch today, yesterday or on another day up to today, and to pause them while they have a rhythm or end the pause, without opening their page. On touch a swipe to the right SHALL say today and a swipe to the left SHALL offer the pause; with a mouse or a keyboard the row SHALL have a control for today. The row's menu SHALL hold all of it. Each SHALL be one step of Undo. A gesture that has nothing to do SHALL not move the row, and nothing SHALL be offered for somebody archived or dead. A person's page SHALL offer yesterday and another day beside today.

#### Scenario: Swiped to the right
- **WHEN** the user swipes Marta's row to the right
- **THEN** she was in touch today, her history has the day, and Undo takes it back

#### Scenario: Yesterday
- **WHEN** the user chooses Yesterday in the menu of Marta's row
- **THEN** her history has yesterday and her row says so

#### Scenario: Nothing to pause
- **WHEN** Tom has no rhythm and the user swipes his row to the left
- **THEN** the row stays where it is and his menu has no Pause

#### Scenario: Without a gesture
- **WHEN** the user reaches a row with the keyboard
- **THEN** its check and its menu are shown and do the same
