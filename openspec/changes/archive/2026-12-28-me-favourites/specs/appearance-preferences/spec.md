## ADDED Requirements

### Requirement: API clients read the favourites
`GET /api/v1/me` SHALL carry `favourites`, the account's stored favourites as a list of `kind:id` entries in the user's order, each entry once, and an empty list when there are none. Entries of an unknown kind or whose item is missing, archived or deleted SHALL be included as stored, so the client decides what it can show. The field is read-only here; the preference is written through sync like every preference. A token limited to chosen workspaces SHALL NOT receive the field, since an entry can name an item outside them.

#### Scenario: Pinned items
- **WHEN** the user pinned a project and then a label on any device and a REST client calls `GET /api/v1/me`
- **THEN** the answer carries `favourites` with the project's entry followed by the label's

#### Scenario: Nothing pinned
- **WHEN** the account has no favourites
- **THEN** the answer carries an empty `favourites` list

#### Scenario: Limited token
- **WHEN** a token limited to one workspace calls `GET /api/v1/me`
- **THEN** the answer has no `favourites` field
