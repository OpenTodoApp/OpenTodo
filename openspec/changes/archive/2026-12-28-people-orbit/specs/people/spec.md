# people Specification Delta

## ADDED Requirements

### Requirement: Orbit
People SHALL show on request everyone who has a rhythm around the user, on the ring of how often they want to hear from them, further out the longer it has been once that time has passed, and never as far as the next ring. The same people SHALL be in the same places each time. The picture SHALL be limited to one circle on request, SHALL open a person from their face by pointer and keyboard, and SHALL have the same people as a list, the longest over their rhythm first. It SHALL show no score and call nobody late.

#### Scenario: Two rhythms
- **WHEN** Mum is in a weekly circle and Lena in a yearly one
- **THEN** Mum is on the inner ring and Lena on the outer one

#### Scenario: Nobody has a rhythm
- **WHEN** no circle has a rhythm
- **THEN** the page says so and offers to make a circle

#### Scenario: A full ring
- **WHEN** 300 people share one rhythm
- **THEN** no face covers another and the list has everyone

### Requirement: Places
A person SHALL have a place where they live, of at most 120 characters, and optionally a time zone; both are content. People SHALL be shown by place on request, the places with most people first, and with the time it is there when a time zone is known; those with no place SHALL come last. No request SHALL leave the device for it.

#### Scenario: The same town
- **WHEN** two people live in "Lisbon" and "lisbon"
- **THEN** they are under one place

### Requirement: Ties
The system SHALL store what one saved person is to another as a personal entity whose kind is content, a known one or a word of 1 to 40 characters. Both their pages SHALL show it, each from its own side. A tie SHALL be between two different people, who have one between them. Deleting a person SHALL hide their ties and restoring them SHALL bring the ties back.

#### Scenario: A parent
- **WHEN** the user says that Mum is the parent of Giulia
- **THEN** Giulia's page lists Mum as parent and Mum's page lists Giulia as child

#### Scenario: Two devices
- **WHEN** two offline devices each tie somebody to Marta
- **THEN** after they sync her page has both ties

### Requirement: Details of one's own
A person SHALL have up to 30 details, each a label of 1 to 40 characters and a value of 1 to 500, both content. The form SHALL suggest the labels used on other people.

#### Scenario: A label used before
- **WHEN** Marta has "Shoe size" and the user adds a detail to Tom
- **THEN** "Shoe size" is offered

### Requirement: Orbit outside the app
Under the token rules of the People API, `/api/v1/people` SHALL read and write the place, time zone and details, and `GET /api/v1/people/{id}/ties` and `PUT` and `DELETE /api/v1/people/{id}/ties/{other}` SHALL list, set and remove ties. The `ot people` commands SHALL do the same. Under the rules of the people tools, `get_person` SHALL return them as untrusted text, `create_person`, `update_person` and `tie_people` SHALL write them, and a tie with a person hidden from AI apps SHALL be in no answer.

#### Scenario: Somebody else's person
- **WHEN** Ben ties a person to one Ada keeps
- **THEN** the server answers 404 `not_found` and stores nothing

#### Scenario: An agent token
- **WHEN** an `agent` token asks for a person's ties
- **THEN** the server answers 403 `insufficient_scope`

#### Scenario: A hidden brother
- **WHEN** Marta's brother is hidden from AI apps and an app reads Marta
- **THEN** the answer names neither him nor the tie
