## ADDED Requirements

### Requirement: Task query views and filters
`list_tasks` SHALL accept the views `completed` (alias `done`), `unfinished`, `in-progress` and `overdue`, an `assignee` filter by account id, email, name or `me`, and a `label` filter accepting one or more labels of which every one must be present. `search_tasks` SHALL accept `project_id`. `list_tasks` task results SHALL include `title` at the top level as well as in `untrusted_text`. `list_members` SHALL list a project's assignable people, and `list_fields` SHALL list custom field definitions and the built-in completion fields.

#### Scenario: Completed view
- **WHEN** an assistant calls `list_tasks` with `view: "completed"`
- **THEN** only finished tasks are returned, newest completion first.

#### Scenario: Multiple labels
- **WHEN** an assistant calls `list_tasks` with `label: ["alpha", "beta"]`
- **THEN** only tasks carrying both labels are returned.

#### Scenario: Project-scoped search
- **WHEN** `search_tasks` is called with `project_id`
- **THEN** matches outside that project are left out.

#### Scenario: Assignable people
- **WHEN** `list_members` is called for a shared project
- **THEN** it returns each member's id, name, email and role.
