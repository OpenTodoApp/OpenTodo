## RENAMED Requirements

- FROM: `### Requirement: Ramble from the command palette`
- TO: `### Requirement: Talk it into tasks from the command palette`

## MODIFIED Requirements

### Requirement: Talk it into tasks from the command palette
Where the assistant is available to the user, the command palette SHALL offer "Talk it into tasks", found also by the search word "ramble", which SHALL open the assistant (the page's composer when the Assistant page is open, otherwise the panel, a full-screen sheet on a phone) with the `capture` skill chosen and, when voice capture is on for the device, the microphone listening. It SHALL have no default keyboard shortcut and SHALL add no sidebar destination. Where the assistant is not available, the entry SHALL NOT be listed.

#### Scenario: Ramble from the palette
- **WHEN** a user with the assistant and voice capture on opens the command palette and chooses "Talk it into tasks"
- **THEN** the panel opens with "Turn this into tasks" chosen and the microphone listening

#### Scenario: Voice capture off
- **WHEN** the same entry is chosen with voice capture off on the device
- **THEN** the panel opens with the skill chosen and the focus in the field, and no microphone starts

#### Scenario: No assistant
- **WHEN** the assistant is off on the server
- **THEN** the palette lists no "Talk it into tasks"

#### Scenario: The old word still finds it
- **WHEN** a user with the assistant types "ramble" in the command palette
- **THEN** "Talk it into tasks" is listed
