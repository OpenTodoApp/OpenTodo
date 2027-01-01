## MODIFIED Requirements

### Requirement: Workspaces settings page
Settings → Workspaces SHALL list the user's workspaces with their role, open each one to rename it, choose its icon and colour, manage members (add by email, change role, remove), groups (create, rename, members, delete), invite links (create with a role and an expiry, copy once, send by email when configured, revoke), switch features, transfer and delete, with every action reachable by keyboard and with the actions disabled and explained while offline, except the workspace's fields, which are operations and work offline. From 768 px the list SHALL be a column beside the open workspace, the open one marked by more than a hover tint and announced as current; below 768 px choosing a workspace SHALL open it as its own view with a Back action to the list. The open workspace SHALL start with a header showing its mark, its name and its number of members, followed by tabs: General (name, colour, icon, for the owner a Fields row that opens the workspace's Fields… dialog (custom-fields "Workspace fields in the Fields dialog"), and Transfer, Delete or Leave in a separated danger zone), Features, Members, Groups and, for the owner and admins, Invites; the default workspace SHALL show General and Features only. Features SHALL list the nine switchable features, one row each with its name and a switch and no description; for a member who is neither owner nor admin the switches SHALL be disabled with one line saying only the owner and admins can change them. Groups SHALL list each group's name, its members' avatars and their count, and opening a group SHALL offer rename, a searchable member picker, each member with Remove, and Delete behind a confirmation that names the projects shared with the group. A member who is neither owner nor admin SHALL see the member and group lists read-only and a Leave action. The page SHALL use the standard settings patterns, with one Help action.

#### Scenario: Owner manages a workspace
- **WHEN** the owner opens Settings → Workspaces → Family
- **THEN** the page shows the name, icon and colour controls, the feature switches, the members with roles, the groups with their members, the pending invite links, and Transfer and Delete in a separated danger zone

#### Scenario: Member sees it read-only
- **WHEN** a `member` of Family opens it in Settings
- **THEN** the members and groups are listed without controls, the feature switches are disabled with one line saying only the owner and admins can change them, and a Leave action is offered

#### Scenario: Features of the default workspace
- **WHEN** a user opens Settings → Workspaces → Personal and chooses the Features tab
- **THEN** the nine features are listed with switches the user can change

#### Scenario: Phone width
- **WHEN** the page is opened on a 360 px wide screen
- **THEN** no horizontal scrolling is needed, the member rows wrap their role control under the name, and every control is at least 44 × 44 px

#### Scenario: Offline
- **WHEN** the page is opened without a network
- **THEN** the cached lists are shown and the controls are disabled with a line saying workspaces need a connection

#### Scenario: Which workspace is open
- **WHEN** the owner of Family and Work opens Family at 1280 px
- **THEN** Family's row in the list carries the current marker and is announced as current, Work's row only tints on hover, and the detail's header reads "Family" with its mark and "3 members"

#### Scenario: Drill down on a phone
- **WHEN** a member opens Settings → Workspaces at 360 px and chooses Family
- **THEN** the list is replaced by Family's detail with a Back action, and Back returns to the list with Family focused

#### Scenario: Edit a group
- **WHEN** an admin opens the group "Adults" in Family, renames it to "Grown-ups" and adds Dan through the member picker
- **THEN** the group is renamed, Dan is listed among its members with Remove, and the list row shows the new name and one more avatar

#### Scenario: Deleting a group asks first
- **WHEN** the owner chooses Delete on "Adults", which is shared on House and Trip
- **THEN** a confirmation names House and Trip as losing access through the group, and the group is deleted only after it is confirmed

#### Scenario: Invite an admin for a day
- **WHEN** the owner creates an invite link with the role Admin and the expiry 1 day
- **THEN** the link is created with role `admin` and an expiry 24 hours ahead, and the pending list shows it as an admin link with its expiry date

#### Scenario: An admin invites members only
- **WHEN** an admin opens the Invites tab
- **THEN** the role choice offers Member only

#### Scenario: The owner opens the workspace's fields
- **WHEN** the owner opens Settings → Workspaces → Personal, offline, and chooses Fields… on the General tab
- **THEN** the Fields of Personal dialog opens and adding a field works at once

#### Scenario: An admin has no Fields row
- **WHEN** an admin of Family who is not its owner opens its General tab
- **THEN** no Fields row is offered

### Requirement: Workspace features
Every workspace SHALL carry `features`, a map from feature id to a boolean, for the nine switchable features `notes`, `calendar`, `habits`, `time-tracking`, `focus`, `routines`, `reviews`, `locations` and `sharing`. A missing key, and a workspace that never stored the map (every workspace that existed before this rule, and every workspace created with `POST /api/v1/workspaces` without starting switches), SHALL read as on. The default workspace of an account created from then on SHALL start with the core only: `notes`, `habits`, `time-tracking`, `focus`, `routines`, `reviews` and `locations` stored as off and `calendar` and `sharing` left on, written with the account and recorded as no audit event; an account created for a demo sandbox SHALL keep an empty map. The owner turns the rest on in the first-run setup (first-run "Full-page setup") or in Settings → Workspaces → Features. Tasks, projects, labels, the Inbox, Today, Upcoming, search, views, comments, reminders, recurrence, Completed and Trash SHALL NOT be switchable. The map SHALL be server-side directory data like the name and icon: never an op, written only through `PATCH /api/v1/workspaces/{id}` with a `features` object, merged key by key into the stored map, by the workspace's owner and admins, or given as the starting switches of `POST /api/v1/workspaces`. A key that is not a known feature id, or a value that is not true or false, SHALL be refused; keys already stored that the server does not know SHALL be kept. Each change SHALL be recorded as its own audit event, `workspace.features_changed`, with the switched ids and never a name. The `reviews` feature covers the Daily check, Close the day, the weekly review, Statistics and Objectives. The map SHALL be delivered with the workspace in every sync response and REST answer and cached on the device, so the switches apply offline; changing them SHALL need a connection, and the devices of every member SHALL be woken to sync, showing the change without a reload.

#### Scenario: Nothing changes at upgrade
- **WHEN** a server is upgraded and an existing account syncs
- **THEN** each of its workspaces carries `features: {}` and every feature shows as before

#### Scenario: A new account starts with the core
- **WHEN** Ada signs up on a server and her device syncs
- **THEN** her default workspace carries `features` with `notes`, `habits`, `time-tracking`, `focus`, `routines`, `reviews` and `locations` false and no `calendar` or `sharing` key, and the sidebar shows the six primary destinations with no Notes or Habits space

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

While the device's current workspace has a feature off, the app SHALL hide that feature's destinations, its palette commands, its `g` keys and its row and panel controls, and SHALL write nothing: the feature's data SHALL be kept, synced and shown again unchanged when the feature is turned on, and the REST API, the CLI, MCP, the export, CalDAV, reminder delivery, recurrence and routines already running SHALL work on all data whatever the switches say. A feature SHALL show only when the current workspace allows it and the person's own switch, where one exists (Habits, Objectives, maps, Daily notes), is on; personal switches SHALL NOT be migrated, and while the workspace has a feature off its personal row SHALL be hidden in Settings. A direct link to a page of a feature that is off SHALL show one line, "{Feature} is off in this workspace.", with Turn on for the owner and admins while online, and nothing more for other members. A value already set (a task's location) SHALL still show; only the offer to add one is hidden. Off SHALL hide starting, never stopping: a running time entry keeps its pill with Stop, and a running Focus session's page offers Stop. Settings sections of a feature (Focus, Calendar, Notes, Routines) SHALL stay, so preferences can still be read and changed.

#### Scenario: Habits off in Family
- **WHEN** Family has Habits off and Bob, who has Habits on, switches to Family
- **THEN** the sidebar, the palette, `g Shift+H` and the task menus offer nothing of Habits, and switching back to Personal shows them again

#### Scenario: Data is kept
- **WHEN** a manager switches Time tracking off and on again
- **THEN** every time entry is still there with its times, and nothing was written to any task

#### Scenario: Direct link
- **WHEN** Bob opens `/habits` in Family while Habits is off there
- **THEN** the page reads "Habits is off in this workspace" without a Turn on button; the owner sees Turn on, and choosing it shows the Habits page

#### Scenario: Personal row hidden
- **WHEN** the current workspace has Reviews off
- **THEN** Settings → How you work shows no Objectives row, and the stored `objectives` preference is unchanged

#### Scenario: A running entry can still be stopped
- **WHEN** a time entry is running and a manager switches Time tracking off
- **THEN** the running pill stays in the sidebar with Stop, and nothing else of time tracking is offered

#### Scenario: A running Focus session can still be stopped
- **WHEN** a Focus session is running and the current workspace has Focus off
- **THEN** opening `/focus` shows "Focus is off in this workspace." with Stop, which ends the session

#### Scenario: Settings sections stay
- **WHEN** the current workspace has Calendar off
- **THEN** Settings still shows the Calendar section with its preferences

#### Scenario: Other routes unaffected
- **WHEN** Family has Locations off and an agent reads a task through MCP
- **THEN** the task's location is returned as before

## ADDED Requirements

### Requirement: Sharing switched off
While `sharing` is off in a workspace, the app SHALL hide there every way to start sharing: Share on a project, in its menus and on its key; Assign on a task, in its menu, the palette and on its key; "Assigned to me" in Views, the palette and on its `g` key; publishing a task or a note as a page; inviting a habit partner; and Delegate while processing the Inbox. It SHALL keep showing what is shared: Share on a project that has other members, groups or pending invitations, a public link, or a waiting invite link; the assignee of a task that has one, and Assign in a project with other people; "Assigned to me" while any of the person's projects shown has other people; the page control of a task or note that is published; and the partners of a habit. The switch SHALL write nothing but itself: no member, grant, link, page or assignment SHALL change, and the REST API, sync, the CLI and MCP SHALL share, assign and publish as before, so it is not a permission. Desk, a feature with its own switch, SHALL follow only that one. "Waiting on someone" and the address of "Assigned to me" SHALL keep working, and the workspace's Members, Groups and Invites, the server's accounts and the agent accounts SHALL keep their place in Settings.

Members and assignees SHALL be read from the device's cache, so the rule holds offline. Public links and published pages are known only from the server, as while Sharing is on, and waiting invite links SHALL be asked for only on a project's page while Sharing is off; offline, or when the request fails, they SHALL count as none. Sharing SHALL NOT be offered as a tile in the setup, be written by the setup's starts, or be counted or listed by the sidebar's features button; the palette SHALL offer "Turn on Sharing" while it is off.

#### Scenario: Someone who works alone
- **WHEN** the owner of the default workspace turns Sharing off and opens a project nobody else is in
- **THEN** the project's header and menu offer no Share, its tasks offer no Assign, and Views has no "Assigned to me"

#### Scenario: A project with other people
- **WHEN** Sharing is off and the user opens a project Bob is a member of
- **THEN** Share, Assignee and "Assigned to me" show as before, and Bob keeps his role

#### Scenario: A project with a public link
- **WHEN** Sharing is off and a project has an active public link
- **THEN** the project keeps its Public badge and Share, where the link can be turned off

#### Scenario: A waiting invite link
- **WHEN** Sharing is off, the device is online and a project has an invite link nobody used yet
- **THEN** the project's page shows Share, where the link can be revoked

#### Scenario: Offline
- **WHEN** Sharing is off and the device is offline
- **THEN** a project with other people shows Share, and any other project does not until the device is online again

#### Scenario: A page already published
- **WHEN** Sharing is off and a note is published as a page
- **THEN** the note's menu still opens its page settings, and a note that is not published offers no Publish

#### Scenario: Turned on again
- **WHEN** the owner turns Sharing on again
- **THEN** every control is back, and every member, link and assignment is as it was

#### Scenario: Other ways in
- **WHEN** Sharing is off and an agent shares a project through the API with a token that may
- **THEN** the project is shared, and its Share control shows on the device after the next sync

#### Scenario: Setup unchanged
- **WHEN** a new account goes through the setup
- **THEN** no tile names Sharing, and Sharing is on afterwards whichever start was chosen
