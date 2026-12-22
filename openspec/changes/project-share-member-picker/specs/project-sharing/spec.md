## ADDED Requirements

### Requirement: Registered member picker
The Share dialog SHALL offer a searchable multi-select picker of registered accounts for project owners and admins, showing each person's name and email. Existing members and pending invitations SHALL be marked and SHALL NOT be added again. Email invitations to new users SHALL remain available through a separate entry.

#### Scenario: Add two registered people
- **WHEN** an owner searches the picker, selects two registered people and chooses a role
- **THEN** both people are added to the project with that role in one action.

#### Scenario: Existing member marked
- **WHEN** a person already in the project appears in the picker
- **THEN** their row is marked as already in the project and picking it does not send another invitation.

#### Scenario: Invite by email
- **WHEN** the owner opens **Invite by email** and submits an address
- **THEN** the project's existing email invitation flow runs.
