## MODIFIED Requirements

### Requirement: Orbit
People SHALL show on request everyone who has a rhythm around the user, on the ring of how often they want to hear from them, further out the longer it has been once that time has passed, and never as far as the next ring. The people of a ring SHALL be spread evenly around it, each ring turned against the one inside it, and the same people SHALL be in the same places each time. The picture SHALL be limited to one circle on request, SHALL open a person from their face by pointer and keyboard, and SHALL have the same people as a list, the longest over their rhythm first. It SHALL show no score and call nobody late.

#### Scenario: Two rhythms
- **WHEN** Mum is in a weekly circle and Lena in a yearly one
- **THEN** Mum is on the inner ring and Lena on the outer one

#### Scenario: Nobody has a rhythm
- **WHEN** no circle has a rhythm
- **THEN** the page says so and offers to make a circle

#### Scenario: A full ring
- **WHEN** 300 people share one rhythm
- **THEN** no face covers another and the list has everyone

#### Scenario: A few people
- **WHEN** two people are on each of the two inner rings
- **THEN** they stand on more than one side of the user

## ADDED Requirements

### Requirement: A person at a glance
A person's details SHALL start with being in touch, what to remember about them and their dates, before how to reach them, circles and ties. Where the details are not beside the open tasks, a line under the name SHALL say how long ago the user was in touch and a date within 30 days, or else the first line of what they are about, and the page SHALL open on the details when no task is open with them.

#### Scenario: On a phone
- **WHEN** Marta was heard from five weeks ago and has her birthday in nine days
- **THEN** the line under her name says both

#### Scenario: Nothing open
- **WHEN** the user opens the dentist on a phone and no task is open with them
- **THEN** the page shows the details
