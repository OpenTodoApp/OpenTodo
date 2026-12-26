## ADDED Requirements

### Requirement: Saved views through MCP

The MCP server SHALL offer the read tool `list_views`, returning the user's live saved views in sidebar order with each view's id, kind, workspace, options and, inside `untrusted_text`, its name and query, optionally limited to one `workspace`. Behind the write permission gate it SHALL offer `create_view`, which saves a list view from a required `name` and `query` and optional `workspace_id`, `pinned`, `group_by`, `sort_by`, `sort_dir`, `layout`, `show_completed`, `color` and `icon`, with the defaults a REST create writes, and `update_view`, which changes those fields of one list view. Option values SHALL be checked against the same sets as the views API, the query SHALL parse with the filter grammar (ciphertext from an encrypted account's machine is stored as given), and a dashboard SHALL be refused by `update_view`. No tool SHALL create dashboards, set on-drop rules or delete a view. Writes SHALL go through the op log as the user with device `agent:<token-id>`, count against the write limits and be audited like every write tool; devices converge at their next sync by last writer wins per field. A token limited to workspaces SHALL get `token_restricted`. The in-app assistant SHALL be able to propose `create_view`, showing the view's name and query for review, and SHALL NOT offer `list_views` or `update_view`.

#### Scenario: An assistant makes a view
- **WHEN** an agent token with both switches on calls `create_view` with name "Urgent work", query `p1 & @work` and `pinned: true`
- **THEN** a pinned list view "Urgent work" with that query exists, grouped by project and sorted by due date, and devices show it after their next sync

#### Scenario: A query that does not parse
- **WHEN** `create_view` gets the query `p1 & ((`
- **THEN** the call is refused with `-32602` naming the query and nothing is written

#### Scenario: Change a view
- **WHEN** `update_view` sets a new query and `pinned: false` on that view
- **THEN** the view has the new query and leaves the sidebar, and calling it again with the same values changes nothing

#### Scenario: Out of reach
- **WHEN** `update_view` names a dashboard or another account's view, or `create_view` carries an `on_drop` rule or a `group_by` outside the set
- **THEN** the call is refused and nothing is written

#### Scenario: A read-only token
- **WHEN** a read-only token calls `create_view`
- **THEN** the result is the `token_scope` tool error and nothing is written
