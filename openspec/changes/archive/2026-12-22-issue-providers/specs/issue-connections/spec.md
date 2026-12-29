## ADDED Requirements

### Requirement: Providers
Issue connections SHALL read from these providers, each with its own token and the shape of a repositories entry, and SHALL never write to any of them. Each provider SHALL report an item as closed in the way its service marks it done, and SHALL map labels (or tags) where the service has them.

| Provider | Host | Token | Repositories entry | Closed when | Labels |
| --- | --- | --- | --- | --- | --- |
| `github` | github.com or GitHub Enterprise | personal access token | `owner/name` | issue closed | labels |
| `gitlab` | gitlab.com or self-hosted | personal access token | `group/project` | issue closed | labels |
| `gitea` | Gitea or Forgejo (Codeberg) | access token | `owner/name` | issue closed | labels |
| `jira` | Jira Cloud or Data Center | `email:api-token` (Cloud) or a personal access token | project key | status category Done | labels |
| `linear` | linear.app only | personal API key | team key | completed or canceled | labels |
| `trello` | trello.com only | `key:token` | board id | card archived or due date complete | labels |
| `redmine` | self-hosted | API key | project identifier | closed status | none |
| `openproject` | self-hosted | API token | project identifier | closed status | none |
| `deck` | Nextcloud | `user:app-password` | board number | card done or archived | labels |
| `azure` | Azure DevOps organization or server collection | personal access token | project name | Closed, Done, Removed, Resolved or Completed | tags |
| `clickup` | app.clickup.com only | personal API token | list id | status of type done or closed | tags |

Requests that only read but are sent as POST (Linear's GraphQL query, Azure DevOps' WIQL query) SHALL be the only non-GET requests.

#### Scenario: Jira Cloud issue done
- **WHEN** a Jira issue assigned to the account moves to a status whose category is Done
- **THEN** the next poll completes its task, as for a closed GitHub issue

#### Scenario: Token in two parts
- **WHEN** a user creates a `trello` connection with a token that has no colon
- **THEN** the response is a 400 `invalid_input` error naming `token` that asks for `key:token`, and nothing is stored

#### Scenario: Unknown provider
- **WHEN** a user creates a connection with `provider: "youtrack"`
- **THEN** the response is a 400 `invalid_input` error naming `provider` that lists the supported ones

#### Scenario: Nothing written back
- **WHEN** a user completes a task that came from a Linear issue
- **THEN** no request reaches Linear because of it

## MODIFIED Requirements

### Requirement: Connection fields
A connection SHALL have a provider (one of the providers in "Providers"); a host, an `https` URL of at most 2,048 characters from which the API address is derived (`http` only for a host the owner's private-network setting allows); a name of at most 100 characters, defaulting to the host; for a hosted-only provider (Linear, Trello, ClickUp) the host SHALL always be that service's address, whatever is sent; a target project the user can write to, or none for the Inbox; a filter; a `map_labels` flag, off by default; a poll interval of 15 minutes to 24 hours, default 30 minutes; and an enabled flag, on by default.

#### Scenario: Invalid host
- **WHEN** a user submits a `ftp://` host, an empty one or one longer than 2,048 characters
- **THEN** the response is a 400 `invalid_input` error naming `host` and nothing is stored

#### Scenario: Interval too short
- **WHEN** a user sets `interval_minutes: 5`
- **THEN** the response is a 400 `invalid_input` error naming `interval_minutes` and the minimum of 15

#### Scenario: Project the user cannot write
- **WHEN** a user names a project that is archived, deleted or shared with them as a viewer
- **THEN** the response is a 400 `invalid_input` error naming `project_id`

#### Scenario: Name defaults to the host
- **WHEN** a user creates a connection to `https://gitlab.example.com` without a name
- **THEN** the connection is named `gitlab.example.com`

#### Scenario: Hosted-only provider
- **WHEN** a user creates a `linear` connection with any host or none
- **THEN** the connection's host is `https://linear.app`

### Requirement: Filter
A connection's filter SHALL have a `scope`: `assigned` (issues assigned to the token's account, the default) or `repositories` (issues assigned to the account in at most 20 listed entries, each in the provider's shape from "Providers"), and at most 10 label names that an issue must all carry to match; a provider without labels SHALL refuse a label filter. Pull requests and merge requests SHALL never match.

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

### Requirement: Connection editor
Adding or editing a connection SHALL take the provider, host, token (a password field, never prefilled; "Replace token" when editing), filter, target project through the project picker, label mapping and interval, and SHALL show the server's validation error beside the field it names. Because connections live on the server, the panel SHALL show the last loaded state while offline and disable actions until the connection returns. The editor SHALL present these fields in three numbered steps on one screen, each with a short heading: 1. "Where" (the service, chosen from a list of the providers, and the host: prefilled and read-only for github.com, prefilled for gitlab.com and Codeberg, empty with an example for self-hosted services, and absent for a hosted-only service), 2. "Access" (the token with a one-line note on the access it needs, the token's shape in the empty field when it has two parts, and a link to create one at the provider), 3. "Which issues and where they go" (the target project, then the filter, naming repositories, projects, teams, boards or lists as the provider does, and without the label filter and label mapping for a provider without labels). Label mapping and the polling interval SHALL be behind "More options", closed by default and open when either differs from its default. Fields SHALL be stacked one per line with their help text under them, the dialog SHALL be at most 36 rem wide, and its actions (Test, Save) SHALL stay visible at the bottom while the steps scroll.

#### Scenario: Token field empty on edit
- **WHEN** a user opens Edit on a connection
- **THEN** the token field is empty and labelled "Replace token", and saving without typing one keeps the stored token

#### Scenario: Validation error shown in place
- **WHEN** the server answers `invalid_input` naming `host`
- **THEN** the dialog stays open with the message beside the host field

#### Scenario: Offline
- **WHEN** the panel is opened without a connection to the server
- **THEN** the previously loaded cards are visible, actions are disabled and the panel says a connection is required

#### Scenario: Short form by default
- **WHEN** a user opens "Connect GitHub"
- **THEN** the editor shows the three steps with GitHub chosen and `github.com` filled in, the token and project fields, and "More options" closed, with Test and Save visible without scrolling at 1280×800

#### Scenario: Hosted-only service
- **WHEN** a user chooses Linear in the editor
- **THEN** no host field is shown, and the filter offers "Assigned to you in these teams"

#### Scenario: Provider without labels
- **WHEN** a user chooses Redmine
- **THEN** the host field is empty with an example, and neither the label filter nor "Use issue labels as labels" is shown

### Requirement: Privacy of tokens and issue content
The server SHALL store tokens outside the database, excluded from backups and exports, SHALL never return them through any API, SHALL never log issue titles, bodies, hosts or tokens at the default log level, and SHALL send a token only to the host it was entered for (for a hosted-only provider, that service's API host).

#### Scenario: Export
- **WHEN** a user exports their data
- **THEN** the export holds the tasks with their `origin` and no connection, host or token

#### Scenario: Network audit
- **WHEN** a connection is enabled and network traffic is inspected
- **THEN** the only outbound connections of the feature are to the connection's host, or for a hosted-only provider to that service's API host
