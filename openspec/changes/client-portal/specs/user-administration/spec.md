## ADDED Requirements

### Requirement: Clients are not accounts
Clients (OpenSpec `client-portal`) SHALL NOT appear in the user list, account counts, seat or tenant limits, owner transfer, member, assignee, mention or sharing pickers, workspace or project membership, or any `/api/v1/users` route, and SHALL be managed only through Settings → Clients. Deleting, deactivating or resetting a client SHALL NOT affect an account with the same address, and the reverse.

#### Scenario: User list
- **WHEN** the owner lists users on a server with three members and twenty clients
- **THEN** the list holds the three members and the owner only

#### Scenario: Assignee picker
- **WHEN** a member opens the assignee picker on a request linked to the client Ana
- **THEN** Ana is not offered
