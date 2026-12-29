## MODIFIED Requirements

### Requirement: People in Today
While People is on, Today SHALL show the people who have a date today, and up to three people who are due, the longest over their rhythm first. A due person with open tasks under To talk about SHALL show the first of them instead of how long it has been, and how many more there are. A due person's action SHALL mark them as heard from today and take them out of Today. Without anybody Today SHALL be as it was. OpenTodo SHALL send no notification about people but the reminders of dates the user set.

#### Scenario: A birthday
- **WHEN** Marta was born on 28 December 1985 and today is 28 December 2026
- **THEN** Today shows Marta and that she turns 41

#### Scenario: Heard from
- **WHEN** the user marks Priya as heard from in Today
- **THEN** she leaves Today, and Undo brings her back

#### Scenario: People off
- **WHEN** the user turns People off
- **THEN** Today shows nobody

#### Scenario: Something to talk about
- **WHEN** Marta is due and "Ask how the move went" and one more task are open under To talk about
- **THEN** Today shows Marta with "Ask how the move went" and +1 instead of how long it has been, and once that task is done, the next one
