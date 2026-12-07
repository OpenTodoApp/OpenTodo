## MODIFIED Requirements

### Requirement: Embedded attachments
An image attachment of a task MAY be embedded in that task's notes or in a comment of the task, and an image attachment of a standalone note MAY be embedded in that note, by reference to its id; the reference carries no bytes and does not change the attachment's quota, permissions or lifecycle. Removing an attachment that a note on this device embeds SHALL ask for confirmation naming the note; after removal, references render as "Removed image". An embed SHALL only ever name an attachment of the same task or the same standalone note; a reference to another parent's attachment or an unknown id SHALL render as "Removed image" and SHALL load nothing. An embedded image SHALL be shown at its own size, at most as wide as the text it sits in, with its height following its aspect ratio: it SHALL NOT be held to a fixed height, cropped or stretched, whether it is portrait, landscape or square.

#### Scenario: Remove an embedded image
- **WHEN** the user removes an attachment that the task's notes embed
- **THEN** a confirmation names the notes, and after confirming the attachment is removed and the note shows "Removed image" in its place

#### Scenario: Reference to another task's file
- **WHEN** a comment body contains `![x](attachment:<id of a file on another task>)`
- **THEN** the app renders "Removed image" and requests nothing for that id

#### Scenario: Image from another note
- **WHEN** the text of the standalone note "Recipes" contains `![x](attachment:<id of a file on the note "Trip">)`
- **THEN** the app renders "Removed image" and requests nothing for that id

#### Scenario: Bytes stay where they are
- **WHEN** a 3 MB photo is embedded in a note
- **THEN** the note's document grows by the reference only, the quota is unchanged, and the bytes are still served solely by the attachment content route

#### Scenario: A phone screenshot keeps its shape
- **WHEN** a 1170 × 2532 px screenshot is embedded in a task's notes whose text is narrower than 1170 px
- **THEN** it shows as wide as the text and as tall as its proportions make it, not shrunk to a short box with empty space beside it
