## ADDED Requirements

### Requirement: Reorder projects over the API
`PATCH /api/v1/projects/{id}` SHALL accept `position`, a number, like the project's other fields, written through the operation log so devices converge on it by last-writer-wins and show the new order after their next sync. Projects SHALL be ordered by position among the projects with the same parent; a client moves a project by writing the midpoint between its new neighbours' positions, as the app does. A value that is not a number SHALL be refused with 400 and nothing written. Who may write it is as for the project's other fields (an admin or the owner of a shared project).

#### Scenario: A client reorders a project
- **WHEN** a client PATCHes `{"position": 1500.5}` on a project with a bearer token
- **THEN** the response is 200 with the project carrying that position, and the sidebar on every device shows it in its new place after sync

#### Scenario: Not a number
- **WHEN** the body sets `position` to `"first"`
- **THEN** the response is 400 and the project is unchanged
