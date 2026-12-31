# people Specification (delta)

## ADDED Requirements

### Requirement: Export as vCards
The user SHALL be able to save one person, or everybody not archived, as a vCard file made on the device, also offline and under end-to-end encryption, and `ot people export` SHALL write the same. A card SHALL hold the name, the nickname, the ways to reach them with their labels, and the birthday of somebody who has not died. It SHALL hold nothing else the user keeps about them, and no text SHALL be able to add a property to a card.

#### Scenario: Back again
- **WHEN** the user exports Marta and imports the file into another account
- **THEN** Marta is there with the same name, nickname, ways and birthday

#### Scenario: Passing somebody on
- **WHEN** the user exports Marta, about whom they noted a gift idea and something to remember
- **THEN** the file has neither
