## ADDED Requirements

### Requirement: Assignee in `ot add --natural`
`ot add --natural` SHALL read `&name` as the quick add does: when the line lands in a project (its `#project`, else `--project`) that is shared, the CLI SHALL read that project's members and set `assignee_id` on the created task to the member the token names, removing the token from the title. In the Inbox, in an unshared project, or for a name that fits nobody or several members, the token SHALL stay in the title and no assignee SHALL be sent.

#### Scenario: Assign from the line
- **WHEN** the shared project Flat has the member Vanessa Rossi and the user runs `ot add --natural "Take out the bins tomorrow &van #flat"`
- **THEN** the task "Take out the bins" is created in Flat, due tomorrow, assigned to Vanessa Rossi

#### Scenario: With --project
- **WHEN** the user runs `ot add --natural "Water plants &vanessa" --project Flat`
- **THEN** the task is assigned to Vanessa Rossi

#### Scenario: Nobody to assign
- **WHEN** the user runs `ot add --natural "Bins &vanessa"` (Inbox), with `#home` (not shared), or `ot add --natural "Bins &nobody #flat"`
- **THEN** the task keeps the `&` word in its title and has no assignee
