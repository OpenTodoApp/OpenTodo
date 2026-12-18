## ADDED Requirements

### Requirement: Habits in the task feed
A user with a feed URL SHALL be able to keep habits out of the task feed through Settings ("Include habits", on by default) and `PATCH /api/v1/calendar-feeds/feed` with `{includeHabits: false}`; `GET`, `POST` and `PATCH` SHALL answer the choice as `feed.includeHabits`. While it is off, `GET /feeds/{secret}/tasks.ics` SHALL leave out every habit and keep every other task, and its `ETag` SHALL differ from the one served while it was on. The choice is server data beside the feed token, never an op: rotating or revoking the URL SHALL keep it. The switch needs a connection like the rest of the feed settings and is read again on the next load.

#### Scenario: Habits left out
- **WHEN** a user with a daily habit and a dated task turns "Include habits" off
- **THEN** the next fetch of the feed holds the task and no event for the habit

#### Scenario: Default
- **WHEN** a user creates a feed URL without touching the switch
- **THEN** the feed holds habits and `feed.includeHabits` is true

#### Scenario: Rotate keeps the choice
- **WHEN** a user who left habits out rotates the feed URL
- **THEN** the new URL's feed leaves habits out too

#### Scenario: No feed
- **WHEN** `PATCH /api/v1/calendar-feeds/feed` is sent while the user has no feed URL
- **THEN** the response is a 404 `not_found` error and nothing is stored

#### Scenario: Invalid body
- **WHEN** the body's `includeHabits` is missing or not a boolean
- **THEN** the response is a 400 `invalid_input` error naming `includeHabits`

#### Scenario: Unauthenticated
- **WHEN** `PATCH /api/v1/calendar-feeds/feed` is sent without credentials
- **THEN** the response is a 401 `unauthorized` error
