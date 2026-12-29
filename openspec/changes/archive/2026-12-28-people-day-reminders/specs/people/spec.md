# people Specification (delta)

## ADDED Requirements

### Requirement: Reminders of dates
For each date of a person the user SHALL be able to choose a reminder on the day or some days before; there SHALL be none until they do. Choosing one SHALL create a task due on the next time of that day, repeating every year, with that reminder and a link to the person, as one step of Undo, also offline and under end-to-end encryption. Choosing another SHALL move the reminder of the same task, and choosing none SHALL move the task to the Trash. A reminder whose moment has passed SHALL wait for the next year.

#### Scenario: Time for a gift
- **WHEN** the user chooses a week before for Marta's birthday on 20 January
- **THEN** a task "Marta's birthday" is due on 20 January every year and its reminder comes on 13 January

#### Scenario: Too late this year
- **WHEN** the birthday is in three days and the user chooses a week before
- **THEN** nothing rings now, and after the task is done the reminder comes a week before the next one

### Requirement: Date reminders follow the person
In the app, a changed date SHALL move its task, and a date taken away, or a person archived, deleted or noted as having died, SHALL move the task to the Trash, in the same step of Undo. Merging two people SHALL keep the reminders of both.

#### Scenario: A corrected birthday
- **WHEN** the user corrects Marta's birthday from 20 January to 3 February
- **THEN** the task is due on 3 February and its reminder comes as many days before as it did

### Requirement: Date reminders outside the app
The API and `ot people remind` SHALL list, set and take off the reminders of a person's dates, and an allowed AI app SHALL be able to set one. A day the person does not have, and a number of days outside 0 to 60, SHALL be refused, and an encrypted account SHALL be answered 409 `encryption_enabled`.

#### Scenario: From the terminal
- **WHEN** the user runs `ot people remind "Marta Ferri" --before 7`
- **THEN** the app shows a week before beside Marta's birthday

## MODIFIED Requirements

### Requirement: People in Today
While People is on, Today SHALL show the people who have a date today, and up to three people who are due, the longest over their rhythm first. A due person's action SHALL mark them as heard from today and take them out of Today. Without anybody Today SHALL be as it was. OpenTodo SHALL send no notification about people but the reminders of dates the user set.

#### Scenario: A birthday
- **WHEN** Marta was born on 28 December 1985 and today is 28 December 2026
- **THEN** Today shows Marta and that she turns 41

#### Scenario: Heard from
- **WHEN** the user marks Priya as heard from in Today
- **THEN** she leaves Today, and Undo brings her back

#### Scenario: People off
- **WHEN** the user turns People off
- **THEN** Today shows nobody
