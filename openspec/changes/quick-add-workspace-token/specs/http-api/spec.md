## ADDED Requirements

### Requirement: Quick-add parse route reads the workspace token
`POST /api/v1/quick-add/parse` SHALL read the workspace token of natural-language-capture ("Workspace token") with the account's workspaces, those it owns or belongs to, and each project's workspace, and SHALL answer an additive `fields.workspace_id` (the named workspace's id, `null` for the default workspace, absent when the line names none), a `workspace` chip, and an additive `unmatched_workspaces` list of `%name` tokens that name no workspace. Without a `%` token a `#name` SHALL resolve as the route does today. The route SHALL stay deterministic, write nothing, and keep its authentication, scopes, limits and errors unchanged.

#### Scenario: Workspace and project
- **WHEN** an account with workspaces "Personal" and "Work", and a project "Website" in Work, POSTs `{"line":"Fix footer %work #web"}` with a bearer token
- **THEN** the response is 200 with `title` "Fix footer", `fields.workspace_id` Work's id, `fields.project_id` Website's id, and a workspace chip and a project chip

#### Scenario: Unknown workspace
- **WHEN** the same account POSTs `{"line":"Plan %wrk"}`
- **THEN** `title` is "Plan %wrk", `fields` has no `workspace_id`, and `unmatched_workspaces` lists `%wrk`

#### Scenario: Anonymous request
- **WHEN** a request without credentials POSTs a line with a `%` token
- **THEN** the response is 401 `unauthorized`

#### Scenario: Over-long line
- **WHEN** the line with a `%` token is 3,000 characters long
- **THEN** the response is 400 `invalid_input` naming `line`
