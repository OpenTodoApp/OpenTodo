## MODIFIED Requirements

### Requirement: Import from a vCard file
The People space SHALL import a vCard file of at most 50 MB and 5,000 cards, read on the device, by showing the people found and importing only those the user chose. A card of a saved person SHALL be marked as already there, or show what changed (see "Importing contacts again"), and be left out of choosing everybody to add. Import SHALL work offline and SHALL be undone as one step.

#### Scenario: Choosing who comes across
- **WHEN** a user opens a file of 300 cards and chooses 4
- **THEN** 4 people are added, and the other 296 are neither stored nor sent to the server

#### Scenario: Not a vCard file
- **WHEN** a user opens a file without any card
- **THEN** the import says so and adds nobody

## ADDED Requirements

### Requirement: Importing contacts again
When contacts from a file or an address book are of people already saved, the import SHALL show what each contact has that the saved person has not or has otherwise, and SHALL change only what the user chose, with nothing chosen at the start and one undo for the whole import. It SHALL recognise a person by name with a number or email address in common, by name alone when one person and one contact have it, and by a number or email address in common when the names fit. It SHALL never remove what the contact lacks, nor touch notes already written. Somebody recognised by name alone SHALL still be addable as another person.

#### Scenario: A changed number
- **WHEN** Marta Ferri's only mobile number changed in Google and the user imports the file again
- **THEN** the import shows the new number and the one it takes the place of, and choosing it changes her number, not her notes, tasks or circles

#### Scenario: A changed surname
- **WHEN** a contact has Marta's number and the name Marta Bianchi
- **THEN** the import offers the new name for Marta Ferri, and nobody is added

#### Scenario: Typed here
- **WHEN** a saved person has an email address their contact lacks
- **THEN** the import does not mention it, and it stays

#### Scenario: A family's landline
- **WHEN** Luca Bianchi's contact has the number saved for Anna Bianchi
- **THEN** Luca is somebody new

#### Scenario: Another person of the same name
- **WHEN** a contact has the name of a saved person and nothing else in common
- **THEN** the user can take over the changes or add them as another person
