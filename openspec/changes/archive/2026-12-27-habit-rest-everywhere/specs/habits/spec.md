## ADDED Requirements

### Requirement: A met target rests everywhere
While Habits is on, a target habit whose current period is met and that holds no check-in today SHALL be left out of Today's habits (the strip, the phone's Habits row and the native Today's Habits card), the widgets' Today list (iPhone, Android and the Apple Watch, which read it) with the Upcoming widget's Today lead, and display mode's Today, until the next period begins. Every one of them SHALL begin a week on the person's first day of the week. Display mode SHALL list a habit whose series date has passed under Today, without a date and never as late. The rule SHALL be read from the device's local rows, work offline and give the same answer on every device after sync.

#### Scenario: A week that starts on Sunday
- **WHEN** the week starts on Sunday and "Watch a movie", once a week, was checked in on Wednesday
- **THEN** on Saturday it is in neither Today's habits, the widgets nor display mode, and on Sunday it is back in all of them

#### Scenario: Display mode dates
- **WHEN** a daily habit's series date is two days ago and display mode shows Today
- **THEN** the habit is under Today, without a date and not in the late colour
