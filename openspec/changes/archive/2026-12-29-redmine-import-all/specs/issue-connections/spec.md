## MODIFIED Requirements

### Requirement: Filter
A connection's filter SHALL have a `scope`: `assigned` (issues assigned to the token's account, the default) `repositories` (issues assigned to the account in at most 20 listed entries, each in the provider's shape from "Providers"), or `all` (every issue of at most 20 listed entries, whoever it is assigned to; only for `github`, `gitlab`, `gitea` and `redmine`, any other provider SHALL answer a 400 `invalid_input` error naming `scope`), and at most 10 label names that an issue must all carry to match; a provider without labels SHALL refuse a label filter. Pull requests and merge requests SHALL never match.

#### Scenario: Repository scope with a label
- **WHEN** the filter is `{"scope": "repositories", "repositories": ["acme/web"], "labels": ["bug"]}`
- **THEN** only issues of `acme/web` assigned to the account and labelled `bug` become tasks

#### Scenario: Too many repositories
- **WHEN** a user lists 21 repositories
- **THEN** the response is a 400 `invalid_input` error naming `repositories` and the limit of 20

#### Scenario: Pull and merge requests
- **WHEN** the provider's issue list contains a pull request or merge request
- **THEN** no task is created for it

#### Scenario: Entry in the wrong shape
- **WHEN** a user lists `acme/web` for a `jira` connection
- **THEN** the response is a 400 `invalid_input` error naming `repositories` that says a project key is expected

#### Scenario: Label filter without labels
- **WHEN** a user sets a label filter on a `redmine` or `openproject` connection
- **THEN** the response is a 400 `invalid_input` error naming `labels`

#### Scenario: Every issue of a repository
- **WHEN** a GitHub connection's filter is `{"scope": "all", "repositories": ["acme/web"], "labels": []}` and `acme/web` has an open issue assigned to nobody
- **THEN** that issue becomes a task, as do the open issues assigned to anyone else

#### Scenario: Every issue of a Redmine project
- **WHEN** a Redmine connection's filter is `{"scope": "all", "repositories": ["my-project"], "labels": []}` and `my-project` has an open issue assigned to nobody
- **THEN** that issue becomes a task, as do the open issues assigned to anyone else

#### Scenario: Every issue where the provider cannot
- **WHEN** a user sets the scope `all` on a `jira` connection
- **THEN** the response is a 400 `invalid_input` error naming `scope`
