## MODIFIED Requirements

### Requirement: Orbit
People SHALL show on request everyone who has a rhythm around the user, on the ring of how often they want to hear from them, further out the longer it has been once that time has passed, and never as far as the next ring. The people of a ring SHALL be spread evenly around it, each ring turned against the one inside it, and the same people SHALL be in the same places each time. On a narrow page the picture SHALL have only the rings somebody is on, and on each as many faces as fit without covering one another or a ring's name, those the user has not been in touch with for longest, and say how many more there are; choosing a ring SHALL list its people, and choosing it again everybody. The picture SHALL be limited to one circle on request, SHALL open a person from their face by pointer and keyboard, and SHALL have the same people as a list, the longest over their rhythm first. It SHALL show no score and call nobody late.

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

#### Scenario: A ring on a phone
- **WHEN** nine people are on the ring of every month on a phone
- **THEN** the ring shows some of their faces and the number of the others, and choosing the ring lists all nine

### Requirement: Places
A person SHALL have a place where they live, of at most 120 characters, and optionally a time zone; both are content. People SHALL be shown by place on request, the places with most people first, and with the time it is there when a time zone is known; those with no place SHALL come last. Each person SHALL stand there as in the list of people. No request SHALL leave the device for it.

#### Scenario: The same town
- **WHEN** two people live in "Lisbon" and "lisbon"
- **THEN** they are under one place

### Requirement: Circles in the user's order
The Circles view SHALL list circles in the user's own order. Each circle's menu SHALL offer Move up and Move down (not at the first or last place), each one step of undo history, written as the circle's `position` offline and converging by last-writer-wins. Under each face the person's name and how long it has been SHALL be centred. On a narrow page a circle SHALL show one line of faces with first names, those the user has not been in touch with for longest, and the number of the others, and SHALL open into the rows of the list, which say how long it has been and offer in touch today; it SHALL stay open or closed while the app is open. The People page SHALL open on the view (Everyone, Circles, Orbit or Places) last chosen on that device, with no setting.

#### Scenario: Family first
- **WHEN** the circles read Work, Friends, Family and the user chooses Move up on Family twice
- **THEN** they read Family, Work, Friends on every device of the user, and Undo moves Family back one place

#### Scenario: Back on Circles
- **WHEN** the user chose Circles, closed the app and opens People again on the same device
- **THEN** People shows Circles

#### Scenario: A circle on a phone
- **WHEN** seven people are in Family and the user opens it on a phone
- **THEN** its four faces and "+3" give way to seven rows, each with how long it has been
