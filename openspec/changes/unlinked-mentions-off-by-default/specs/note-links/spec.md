## MODIFIED Requirements

### Requirement: Unlinked mentions can be turned off
Settings › Features SHALL offer an **Unlinked mentions** switch, off by default, stored as the synced preference `user_prefs.unlinked_mentions` ("on" shows; empty, "off" or any other value hides and is kept), written offline first and converging by last-writer-wins. While it is off, the device SHALL not scan for unlinked mentions and the folded Unlinked mentions line SHALL not show under any note, task or project; Linked references SHALL show as before. Turning it on SHALL scan and show the line on the account's devices after sync.

#### Scenario: Fresh account
- **WHEN** a new account opens a project, task or note whose text names another item's title without linking to it
- **THEN** no Unlinked mentions line shows and nothing is scanned until the user turns the switch on

#### Scenario: Turned off
- **WHEN** the user turns Unlinked mentions off
- **THEN** no Unlinked mentions line shows on any of their devices after sync, nothing is scanned, and Linked references still do

#### Scenario: Turned back on
- **WHEN** the user turns it on again in Settings → Features
- **THEN** the folded line shows with its count on that device and, after sync, on the account's other devices
