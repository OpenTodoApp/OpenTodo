## MODIFIED Requirements

### Requirement: What is open with a person
A person's page SHALL list the user's open tasks with them in groups: **Waiting on** (tasks waiting on them), **To talk about** and **To do**, then **Lent** and **Borrowed** while they hold a task. A group SHALL be shown while it holds a task or one is being added to it, and the page SHALL say so when nothing is open. A task that waits on a name without a link SHALL count for the one person with that name or nickname, ignoring case, and for nobody when several match. A task SHALL be linked to a person, moved to another group and taken off a person from its menu, each in one step of undo history. The page SHALL work offline and reflect remote changes live.

#### Scenario: A name typed before the person was saved
- **WHEN** "Boiler quote" waits on "marco" and the user saves a person named Marco
- **THEN** "Boiler quote" is under Waiting on, on Marco's page

#### Scenario: Two people with one name
- **WHEN** two saved people are named Marco and a task waits on "Marco" without a link
- **THEN** the task is on neither page

#### Scenario: Completed on the page
- **WHEN** the user completes a task on a person's page
- **THEN** the task is completed everywhere, and Undo reopens it

### Requirement: A person at a glance
Under a person's name the page SHALL say how long ago the user was in touch, in the warning colour once the rhythm has passed, how often they want to be, until when they are paused, and a date within 30 days. The rhythm there SHALL be the menu that changes it and pauses or resumes. Where the details are not beside the open tasks and there is neither a day in touch nor a date to say, the first line of what they are about SHALL stand there, and the page SHALL open on the details when no task is open with them. The details SHALL start with what to remember about them, the next meetings and their dates, before how to reach them, circles and ties. Where the page is narrow, as on a phone, the face SHALL stand beside the name without the coloured band; a picture chosen for the top SHALL stay.

#### Scenario: On a phone
- **WHEN** Marta was heard from five weeks ago and has her birthday in nine days
- **THEN** the line under her name says both

#### Scenario: Nothing open
- **WHEN** the user opens the dentist on a phone and no task is open with them
- **THEN** the page shows the details

#### Scenario: No band on a phone
- **WHEN** the user opens Marta, who has no top picture, on a 390 px phone
- **THEN** her face is beside her name at the top of the page, and on a wide screen the band in her colour is above them

### Requirement: History
A person's page SHALL list the days the user was in touch with them, the newest first, each with how it was (in person, a phone call or a message) and one line of up to 280 characters on what about, both optional. The user SHALL be able to add a day up to today from the page's Add, change a line and delete it, each as one step of Undo. The last day in touch SHALL always be the newest one. A last day in touch from an older app, an import or the API SHALL be in the list too, and SHALL stay when a newer day is added here. On an encrypted account how and what about SHALL be encrypted. There SHALL be no photos and no diary pages.

#### Scenario: A call last week
- **WHEN** the user adds a phone call on Monday about the boiler to Marco, last in touch in October
- **THEN** his history has Monday with its words above October, and he was last in touch on Monday

#### Scenario: The newest line is deleted
- **WHEN** the user deletes that line
- **THEN** he was last in touch in October again

#### Scenario: Said on two devices
- **WHEN** the user says In touch today on two devices that are offline
- **THEN** after both sync there is one line

## ADDED Requirements

### Requirement: Actions on a person's page
Under the name a person's page SHALL offer **In touch today**, with yesterday and another day beside it, a call and an email when there is a number and an address, and one **Add**. Once they were in touch today the action SHALL stay in its place, done. Add SHALL offer something to talk about, to wait on, to do, lent or borrowed, and a day in touch; on a phone it SHALL be the round add button. Nothing else on the page SHALL add a task. Somebody archived or dead SHALL not be offered In touch today, and somebody dead no open task.

#### Scenario: From the round button
- **WHEN** the user taps the round button on Marta's page and chooses To talk about
- **THEN** the page shows the open tasks with a line under To talk about, and Enter adds what is typed there

#### Scenario: Said today
- **WHEN** the user chooses In touch today
- **THEN** her history has today, the action is shown as done, and another day can still be added

### Requirement: Correcting a detail in its place
What to remember, dates, gift ideas and what is known about a person SHALL each be changed where they are read: the section becomes a form with Save and Cancel, Escape cancels, and only that section can be edited at a time. Saving SHALL write only what changed, as one step of Undo. At the end of the details the page SHALL offer what is still missing, each opening its section with a new line. Editing the whole person, with their name and pictures, SHALL stay in the page's menu. What the device cannot read SHALL not be offered for change.

#### Scenario: One line to correct
- **WHEN** the user chooses the pencil beside To remember, changes the text and saves
- **THEN** the new text stands in its place and nothing else of the person was written

#### Scenario: A missing birthday
- **WHEN** Tom has no birthday and the user chooses Birthday at the end of his details
- **THEN** the dates open with an empty birthday to fill in
