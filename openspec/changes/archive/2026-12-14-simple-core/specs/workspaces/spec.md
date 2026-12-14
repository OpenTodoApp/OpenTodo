## MODIFIED Requirements

### Requirement: Workspace features
Every workspace SHALL carry `features`, a map from feature id to a boolean, for the eight switchable features `notes`, `calendar`, `habits`, `time-tracking`, `focus`, `routines`, `reviews` and `locations`. A missing key, and a workspace that never stored the map (every workspace that existed before this rule, and every workspace created with `POST /api/v1/workspaces` without starting switches), SHALL read as on. The default workspace of an account created from then on SHALL start with the core only: `notes`, `habits`, `time-tracking`, `focus`, `routines`, `reviews` and `locations` stored as off and `calendar` left on, written with the account and recorded as no audit event; an account created for a demo sandbox SHALL keep an empty map. The owner turns the rest on in the start guide (first-run "Three-step first run") or in Settings → Workspaces → Features. Tasks, projects, labels, the Inbox, Today, Upcoming, search, views, sharing, comments, reminders, recurrence, Completed and Trash SHALL NOT be switchable. The map SHALL be server-side directory data like the name and icon: never an op, written only through `PATCH /api/v1/workspaces/{id}` with a `features` object, merged key by key into the stored map, by the workspace's owner and admins, or given as the starting switches of `POST /api/v1/workspaces`. A key that is not a known feature id, or a value that is not true or false, SHALL be refused; keys already stored that the server does not know SHALL be kept. Each change SHALL be recorded as its own audit event, `workspace.features_changed`, with the switched ids and never a name. The `reviews` feature covers the Daily check, Close the day, the weekly review, Statistics and Objectives. The map SHALL be delivered with the workspace in every sync response and REST answer and cached on the device, so the switches apply offline; changing them SHALL need a connection, and the devices of every member SHALL be woken to sync, showing the change without a reload.

#### Scenario: Nothing changes at upgrade
- **WHEN** a server is upgraded and an existing account syncs
- **THEN** each of its workspaces carries `features: {}` and every feature shows as before

#### Scenario: A new account starts with the core
- **WHEN** Ada signs up on a server and her device syncs
- **THEN** her default workspace carries `features` with `notes`, `habits`, `time-tracking`, `focus`, `routines`, `reviews` and `locations` false and no `calendar` key, and the sidebar shows the six primary destinations with no Notes or Habits space

#### Scenario: Demo sandbox keeps everything
- **WHEN** a visitor opens a demo instance and gets a sandbox account
- **THEN** its default workspace carries `features: {}` and every feature shows

#### Scenario: Owner switches Habits off
- **WHEN** the owner of Family sends `PATCH /api/v1/workspaces/{id}` with `{"features":{"habits":false}}`
- **THEN** the response is 200 with `features` holding `habits: false`, and Bob's open device in Family syncs and stops showing Habits without a reload

#### Scenario: Merged per key
- **WHEN** one admin sends `{"features":{"habits":false}}` and then another sends `{"features":{"focus":false}}`
- **THEN** the workspace's `features` holds both `habits: false` and `focus: false`

#### Scenario: Unknown key
- **WHEN** an admin sends `{"features":{"habit":false}}`
- **THEN** the response is 400 `invalid_input` naming `habit`, and nothing is stored

#### Scenario: Null value
- **WHEN** an admin sends `{"features":{"habits":null}}`
- **THEN** the response is 400 `invalid_input` naming `habits`, and nothing is stored

#### Scenario: Not a member
- **WHEN** an account that is not a member of Family sends a `features` change to it
- **THEN** the response is 404 `not_found`, as for a workspace that does not exist

#### Scenario: Audited
- **WHEN** the owner switches Focus off
- **THEN** an audit event `workspace.features_changed` is recorded with the workspace id and `focus=off`, and no `workspace.renamed` event

#### Scenario: A member cannot switch
- **WHEN** a `member` of Family sends a `features` change
- **THEN** the response is 403 `forbidden` and nothing changes

#### Scenario: Anonymous and demo
- **WHEN** a request without credentials, or a demo account, sends a `features` change
- **THEN** the response is 401 `unauthorized`, or 403 `demo_restricted` on a demo instance, and nothing changes

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** the cached switches still decide what is shown, and the Features tab's switches are disabled with the line saying workspaces need a connection
