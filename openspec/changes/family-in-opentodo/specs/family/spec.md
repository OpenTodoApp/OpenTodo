# Spec Delta

## ADDED Requirements

### Requirement: Family is off until the owner turns it on

The server SHALL serve nothing of Family and run none of its jobs until the owner turns on **Family** in Settings →
Features.

#### Scenario: Off
- **WHEN** Family is off and someone opens `/family/` or calls `/api/v1/family/home`
- **THEN** the server answers not found

#### Scenario: Signed out
- **WHEN** Family is on and a request to `/api/v1/family/home` carries no session
- **THEN** the server answers unauthorized and shows nothing of any home

#### Scenario: Not a member
- **WHEN** a signed-in member asks for a home whose workspace they do not belong to
- **THEN** the server answers not found

### Requirement: A home is a workspace, readable in OpenTodo

A member who can manage a workspace SHALL be able to make it a home. Everything Family keeps about chores, lists, meals and
people SHALL stay tasks and notes of that workspace, readable and editable in OpenTodo, and every change SHALL be an op that
converges on all devices.

#### Scenario: Taken in Family, seen in OpenTodo
- **WHEN** Ari takes "Empty the dishwasher" in Family
- **THEN** it is in Ari's Today in OpenTodo, assigned to Ari, on every device after sync

#### Scenario: Offline
- **WHEN** Ari ticks a chore on a phone without a network
- **THEN** the tick is applied once when the network returns, with the time it was made

#### Scenario: Leaving
- **WHEN** a manager turns the home off
- **THEN** every task and note stays in the workspace, and Family's own data for it is deleted after a confirmation

### Requirement: The home's tablet needs no email

A manager SHALL be able to pair a tablet with a short-lived code. The tablet SHALL see and do only what everyone in that home
may, and SHALL be revocable.

#### Scenario: Paired
- **WHEN** Sam creates a code and types it on the kitchen tablet within ten minutes
- **THEN** the tablet shows the home's shared Today, and nothing of other workspaces

#### Scenario: Wrong or old code
- **WHEN** a code is wrong, used or older than ten minutes
- **THEN** pairing fails, and after five failures from one address the server waits before accepting another try

#### Scenario: Revoked
- **WHEN** Sam removes the tablet from the home's devices
- **THEN** its next request is refused and it shows the pairing screen
