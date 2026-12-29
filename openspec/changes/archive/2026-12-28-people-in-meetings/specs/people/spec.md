## ADDED Requirements

### Requirement: People in a calendar event
While People is on, the details of a calendar event SHALL list the saved people who are in it, each with their name as a link to their page and their open tasks, in the order of their page, at most three and then how many more. A person is in an event when a guest has one of their email addresses, whatever its case; else when a guest has their name or nickname, whatever its case; and, for an event without guests only, when their name or nickname stands in the title as whole words with the same case. What fits two people SHALL match neither. The match SHALL happen on the device, so it works offline and on an encrypted account.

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

### Requirement: Next meetings with a person
A person's page SHALL list in Details up to three next events they are in, from the calendars this device already has, the soonest first; without one it SHALL show nothing about meetings. `ot people show` SHALL list the same from the next 30 days.

#### Scenario: A meeting on Thursday
- **WHEN** an event on Thursday at 10:00 has Marco as a guest
- **THEN** Marco's page shows its title, day and time in Details

#### Scenario: Already over
- **WHEN** the only event with Marco ended an hour ago
- **THEN** the page shows no meeting

### Requirement: People in events for AI apps
`list_calendar_events` SHALL add the saved people in an event as `people`, each with an id and a name as untrusted text, only for an app the user lets see their people, while People is on, and never a person hidden from AI apps. The guests themselves SHALL never be in its answer.

#### Scenario: Allowed
- **WHEN** the user lets AI apps see their people and an app lists the events
- **THEN** an event with Marco has `people` with his id and name, and no address of anybody

#### Scenario: Not allowed
- **WHEN** the switch is off
- **THEN** no event has `people`

#### Scenario: Hidden from AI apps
- **WHEN** Marco is hidden from AI apps
- **THEN** no event names him in `people`
