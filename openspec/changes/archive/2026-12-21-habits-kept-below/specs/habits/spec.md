## ADDED Requirements

### Requirement: Kept habits at the end of Today
While Habits is on and Today shows habits, once every habit Today shows is kept today, Today SHALL show them at the end of the list instead of above the first task group: after the Done today group when it is shown, and before Close the day. This holds for the cards of a wide list, the phone's Habits row and the native Today's Habits card alike; they keep everything else they do. While any habit Today shows is still to do, Today SHALL show them above the first task group as before. Presentation only: it follows the device's own rows and check-ins, offline too, and converges as they do.

#### Scenario: Every habit kept
- **WHEN** Read is today's only habit and the person checks it in
- **THEN** Habits shows "1 of 1" at the end of Today, under Done today and above Close the day, and nothing about habits is left at the top

#### Scenario: One still to do
- **WHEN** Read is kept and Stretch is still due today
- **THEN** Habits stays above the first task group

#### Scenario: A check-in taken back
- **WHEN** every habit is kept and the person takes back Read's check-in
- **THEN** Habits returns above the first task group
