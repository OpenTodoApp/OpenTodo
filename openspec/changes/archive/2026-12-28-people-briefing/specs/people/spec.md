## MODIFIED Requirements

### Requirement: People in a calendar event
While People is on, the details of a calendar event SHALL list the saved people who are in it, each with their name as a link to their page, what is good to know before meeting them, and their open tasks, in the order of their page, at most three and then how many more. A person is in an event when a guest has one of their email addresses, whatever its case; else when a guest has their name or nickname, whatever its case; and, for an event without guests only, when their name or nickname stands in the title as whole words with the same case. What fits two people SHALL match neither. The match SHALL happen on the device, so it works offline and on an encrypted account.

#### Scenario: A guest by address
- **WHEN** an event has the guest `Marco.B@Example.org` and the saved Marco Bianchi has the email `marco.b@example.org`
- **THEN** the event's details show Marco Bianchi with his open tasks

#### Scenario: A private appointment
- **WHEN** an event without guests is called "Lunch with Marco" and one person has the nickname Marco
- **THEN** the event's details show that person

#### Scenario: Two people fit
- **WHEN** two saved people have the nickname Marco
- **THEN** "Lunch with Marco" shows neither

#### Scenario: Nobody saved
- **WHEN** no guest of an event is a saved person
- **THEN** its details are as they were, and no guest is listed

## ADDED Requirements

### Requirement: What is good to know before a meeting
For each person in an event, its details SHALL show, each only when there is one: what to remember about them; the next of their dates within 30 days, with the gift ideas; how long ago the user was in touch; and the two newest notes that link to them. All of it SHALL come from the device, offline and on an encrypted account.

#### Scenario: Lunch with Marta
- **WHEN** Marta has something to remember, a birthday in 9 days, gift ideas and a note that links to her, and the user opens "Lunch with Marta"
- **THEN** the details show all four with her open tasks

#### Scenario: Only a name
- **WHEN** nothing but a name is kept for somebody
- **THEN** the details show only the name

### Requirement: Today's meetings with people
While People is on, Today SHALL show up to three of today's timed events with a saved person who is not archived and has not died, until each ends, the soonest first, with their faces; one SHALL open what is good to know. While Today shows the day's events, their rows SHALL carry the faces instead. An event hidden from Today SHALL not show.

#### Scenario: A lunch at one
- **WHEN** today's calendar has "Lunch with Marta" at 13:00
- **THEN** Today shows it with her face above the tasks until it ends

#### Scenario: All day
- **WHEN** an all-day event is called "Marta away"
- **THEN** Today shows no meeting

### Requirement: After a meeting
Once an event of today has begun, its details SHALL offer to note that the user was in touch with each person, unless that is noted already, with Undo. OpenTodo SHALL never note it by itself. While Notes is on, the details SHALL offer a new note named after the event and its day that links to each person in it.

#### Scenario: They met
- **WHEN** lunch began an hour ago and the user marks Marta as in touch
- **THEN** her page says today, and the offer is gone

#### Scenario: Notes for the next time
- **WHEN** the user takes notes in "Lunch with Marta" and opens another event with her a month later
- **THEN** its details list that note

### Requirement: Meetings in the terminal
`ot people meetings` SHALL list the timed events of a day, today unless `--on`, that have not ended and have a saved person in them, each person with when the user was in touch, the dates of the next 30 days with gift ideas, what to remember and the open tasks; `--json` SHALL give the events, people and tasks as other commands do.

#### Scenario: Tomorrow
- **WHEN** the user runs `ot people meetings --on tomorrow` and tomorrow has "Lunch with Marta"
- **THEN** it prints the lunch, what to remember about Marta and the tasks open with her
