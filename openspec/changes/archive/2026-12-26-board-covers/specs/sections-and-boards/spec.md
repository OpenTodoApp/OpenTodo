## ADDED Requirements

### Requirement: Picture covers on cards
A project board SHALL offer opt-in picture covers, off by default, turned on and off with the checkable item "Show covers on cards" in the board's page menu and stored as the user's personal preference of that project (`card_covers` of the project preferences), so each member of a shared project, viewers included, chooses for themselves. The choice SHALL be an operation written locally first, working offline, following the user to their devices and converging by last writer wins; a missing or unknown stored value SHALL read as off. When on, a card whose task has a cover SHALL show the picture across the top of the card, above the title, at a fixed height, cropped to fill the card's width; the picture is decorative and the card's accessible name is unchanged. A task's cover SHALL be chosen by its `cover` field: empty for the task's first image attachment by creation time, an attachment id for that attachment, or `none` for no cover; candidates are the task's own image files that are not removed and not attached to a comment, and an id that names no candidate SHALL read as empty. The picture SHALL come only from the bytes on the device or the app's own attachment content route, and an encrypted image SHALL be decrypted on the device; when the device cannot show it (offline without the bytes, no key, missing on the server), the card SHALL look as it does without covers. The server SHALL never compute or serve a cover of its own.

#### Scenario: Turn covers on for one project
- **WHEN** the user chooses "Show covers on cards" in the menu of the board of "Renovation", whose task "Kitchen cabinets" has a photo attached
- **THEN** the "Kitchen cabinets" card shows the photo above its title, cards without images are unchanged, the boards of other projects are unchanged, and the user's phone shows the covers after sync

#### Scenario: Personal on a shared project
- **WHEN** Ana turns covers on for the shared project "Renovation"
- **THEN** Ben, a member, still sees the cards without covers until he turns them on himself

#### Scenario: Choose another picture
- **WHEN** covers are on and the user chooses "Use as cover" on the second photo of "Kitchen cabinets" while offline
- **THEN** the card shows the second photo at once, and every device shows it after sync

#### Scenario: No cover for one task
- **WHEN** the user chooses "Stop using as cover" on the current cover of "Pick paint colours"
- **THEN** that card shows no picture while the other cards keep theirs

#### Scenario: The cover is removed
- **WHEN** the attachment chosen as a task's cover is removed and the task has another image
- **THEN** the card shows the task's first remaining image, and with no image left it shows no picture

#### Scenario: Concurrent choices
- **WHEN** two devices choose different covers for the same task while offline and both sync
- **THEN** every device shows the cover written with the greater timestamp

#### Scenario: Encrypted image
- **WHEN** an encrypted account turns covers on and a card's image is encrypted
- **THEN** the card shows the image decrypted on the device, and a device without the key shows the card without a cover, never an error

#### Scenario: Choosing only where covers are on
- **WHEN** the user opens a task with two images in a project whose covers are off
- **THEN** the attachments list offers no cover choice
