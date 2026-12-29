## ADDED Requirements

### Requirement: A whole workspace under Only
When the account has more than one workspace, Only in the Away dialog SHALL also offer each workspace. A chosen workspace SHALL cover the user's repeating tasks that belong to it: those in its projects and sub-projects and those without a project, placed as the workspace partition places them. The rules of "Set an away period" SHALL still hold: a series assigned to someone else is never covered, a series of a shared project only when that project is chosen, and a series the user may not edit never. `POST /api/v1/away` SHALL accept `workspaces`, a list of workspace ids, with the same meaning, and SHALL answer 404 for a workspace the caller does not have; `ot away` SHALL send the command's workspace (`--workspace`, `OPENTODO_WORKSPACE` or the profile) as `workspaces`. Pausing reminders SHALL stay for the whole account.

#### Scenario: Away for Work only
- **WHEN** the user has Personal and Work, chooses Only and the workspace Work, with a daily "Standup" in Work without a project, a daily "Report" in Work's project Sprint and a daily "Water the plants" in Personal
- **THEN** Standup's and Report's occurrences in the period are skipped and Water the plants keeps its dates

#### Scenario: From the CLI
- **WHEN** the user runs `ot away 2030-01-08 2030-01-10 --workspace Work`
- **THEN** only Work's repeating tasks are skipped

#### Scenario: Unknown workspace
- **WHEN** a request posts `workspaces` with an id the caller does not have
- **THEN** the answer is 404 `not_found` and nothing is written
