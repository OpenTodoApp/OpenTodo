## ADDED Requirements

### Requirement: A task for a circle
A circle's menu SHALL offer **Task for everyone…** when somebody is in it, asking for a title, a date (today at first, or none) and which of its people, all ticked at first, with the count ticked. **Add** SHALL make, as one step of Undo and offline, one Inbox task with that title and date and under it an undated subtask named after each person ticked, linked to them under **To do**. Nobody archived or who has died SHALL be listed.

#### Scenario: Wishes for the new year
- **WHEN** Friends holds Lena and Tom, and on 1 January the user chooses Task for everyone… in it, types "Happy new year", unticks Tom and adds
- **THEN** the Inbox has "Happy new year" for 1 January with one subtask "Lena", which Lena's page lists under To do, and Tom's page nothing

#### Scenario: Undo
- **WHEN** the user then chooses Undo
- **THEN** the task, its subtasks and their links are gone

#### Scenario: Somebody archived
- **WHEN** Ada is archived and in Friends
- **THEN** the dialog does not list her and no subtask is made for her
