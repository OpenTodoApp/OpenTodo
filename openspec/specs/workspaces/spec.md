# workspaces Specification

## Purpose
Lets one account keep separate rooms on one server, each with its own projects, labels, views, members and groups, so that work and home stay apart and a project can be shared with a group of people in one step, without changing how data syncs or who can see what.

## Requirements

### Requirement: Workspace entity
A workspace SHALL have an id, a name of 1 to 60 characters, an optional icon from the app's icon set, an optional colour, an owner account, a creation time and an optional deletion time. Every account SHALL have exactly one *default workspace*, created by the server when the account is created (and once, at upgrade, for every existing account), named "Personal" until renamed, which SHALL NOT be deletable. Workspaces, their membership and their groups SHALL be server-side data: they are never written to the operation log, they change only through authenticated routes, and they are delivered to every device of each member through the sync exchange and cached locally, so the sidebar, pickers and counts work offline from the cache.

#### Scenario: Existing account after upgrade
- **WHEN** a server with three accounts is upgraded and each account syncs
- **THEN** each account has one default workspace holding every project, label, view and task it had, named "Personal", and nothing else about the account's data or ids has changed

#### Scenario: Create a workspace
- **WHEN** a signed-in user posts `{"name":"Work"}` to `/api/v1/workspaces`
- **THEN** the response is 201 with the workspace's `id`, `name`, `role: "owner"` and empty `members` and `groups` lists, and the user's other devices receive it on their next sync

#### Scenario: Create while offline
- **WHEN** the device is offline and the user opens "New workspace"
- **THEN** the form says a connection is needed, and no workspace is created locally

#### Scenario: Default workspace cannot be deleted
- **WHEN** the owner deletes their default workspace
- **THEN** the response is 409 `default_workspace` and nothing changes

#### Scenario: Invalid name
- **WHEN** the body carries an empty name, a name over 60 characters or an icon outside the catalogue
- **THEN** the response is 400 `invalid_input` naming the field

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches any workspace route
- **THEN** the response is 401 `unauthorized`

### Requirement: What belongs to a workspace
A project, a label, a saved view and a task without a project SHALL each carry an additive `workspace_id` field, written and synced as an ordinary operation and converging by last-writer-wins; absent or null SHALL mean the account's default workspace. A task with a project SHALL belong to its project's workspace, whatever its own `workspace_id` says. Sections, custom fields, comments, attachments, reminders and time entries SHALL belong to their task's or project's workspace. Favourites and promoted destinations SHALL be read per workspace from the existing preference values (an entry whose item is in another workspace is ignored there, never rewritten). A device that has not received a workspace named by an entity SHALL show that entity in the default workspace until the workspace arrives, and SHALL write nothing.

#### Scenario: Older client ignores the field
- **WHEN** a client from before this change syncs an account with two workspaces
- **THEN** it lists every project, label and task in one sidebar as before, and the ops it writes carry no `workspace_id`, so its new projects land in the default workspace

#### Scenario: New project in the current workspace
- **WHEN** the user is in "Work" and creates a project "Website"
- **THEN** the project's `workspace_id` is "Work"'s id, it appears in the Work sidebar at once, offline too, and on other devices after sync in Work and nowhere else

#### Scenario: Task follows its project
- **WHEN** a task whose own `workspace_id` names "Personal" is moved into the project "Website" of "Work"
- **THEN** it appears in Work's "Website" and in no view of Personal, and its own `workspace_id` is not rewritten

#### Scenario: Concurrent moves converge
- **WHEN** device A moves the label "errand" to "Work" offline while device B moves it to "Family" offline, and both sync
- **THEN** every device shows the label in the workspace of the write with the greater timestamp

#### Scenario: Unknown workspace
- **WHEN** a project arrives whose `workspace_id` names a workspace this device has not received
- **THEN** the project is listed in the default workspace, no operation is written, and it moves to its workspace once that workspace arrives in a sync response

### Requirement: The current workspace on a device
Each device SHALL remember the current workspace (never synced; the default workspace on a device that has not chosen one, or whose chosen workspace is gone), or All workspaces (see "All workspaces"). The sidebar's header row SHALL be the workspace control: the current workspace's icon or colour and name, or "All workspaces", opening a switcher that lists, when the account has two or more workspaces, All workspaces first with its Today count, then the user's workspaces with their Inbox and Today counts, marks the current choice, and offers "New workspace" and "Manage workspaces". Outside All workspaces, every view, group, count, search and quick add SHALL show and act on the current workspace only, the command bar's search included (in All workspaces it searches every shown workspace and names each result's workspace): Inbox, Today, Upcoming, Calendar, Loop home, Next, Waiting, Anytime, Someday, Assigned to me, Completed, Updates, Trash, Filter, Review, Statistics, the Favourites, Projects, Labels and Filters groups, the labels overview, the archived projects list and the Plan. Switching SHALL keep the current view when it exists in the target (the Inbox stays the Inbox; Today, Upcoming and the Calendar pages stay when switching to or from All workspaces) and open the Inbox otherwise, or Today when the target is All workspaces. The switcher SHALL be reachable by keyboard from the sidebar and through the palette commands "Switch to workspace …" (one entry per workspace), "Switch to All workspaces" (with two or more workspaces) and "New workspace"; no default key SHALL be assigned.

#### Scenario: Switch keeps the view
- **WHEN** the user is in Today of "Personal" with 4 tasks and switches to "Work"
- **THEN** Today shows Work's tasks due today, the sidebar's groups show Work's projects and labels, Inbox and Today counts are Work's, and the header reads "Work"

#### Scenario: Switch from a project
- **WHEN** the user is in the project "Garden" of "Personal" and switches to "Work"
- **THEN** the Inbox of Work opens, and switching back to Personal opens Personal's Inbox (the device does not return to "Garden")

#### Scenario: Remembered per device
- **WHEN** the user switches to "Work", reloads the app, and opens the app on another device
- **THEN** this device opens in Work and the other device opens in the workspace it last used

#### Scenario: Chosen workspace gone
- **WHEN** the device last used a workspace the user has since left or deleted
- **THEN** the app opens in the default workspace and a toast says the workspace is no longer available

#### Scenario: Offline switch
- **WHEN** the device is offline
- **THEN** the switcher lists the cached workspaces with their counts and switching works, to All workspaces too

#### Scenario: Palette crosses workspaces
- **WHEN** the user is in "Personal", opens the palette and types the title of a task that lives in "Work"
- **THEN** the task is not listed; only in All workspaces does the same search list it, with "Work" as its marker, and picking it switches the device to Work and opens the task

#### Scenario: Keyboard only
- **WHEN** the user focuses the workspace control with the keyboard, presses Enter, moves with the arrows and presses Enter on "Work"
- **THEN** the device switches to Work and focus lands on the page heading

#### Scenario: One workspace
- **WHEN** the account has only its default workspace
- **THEN** the switcher and the palette offer no All workspaces choice

### Requirement: Links and notifications across workspaces
Opening an address that names an entity of another workspace (`?task=<id>`, `/project/<id>`, `/task/<id>`, a notification, a saved view's route) SHALL switch the device to that entity's workspace and open it, with a toast naming the switch. The address format SHALL not change. The bottom tab bar on phones SHALL act on the current workspace and SHALL be unchanged.

#### Scenario: Notification from another workspace
- **WHEN** the user is in "Personal" and opens a notification for a mention in a task of "Work"
- **THEN** the device switches to Work, the task opens, and a toast reads "Switched to Work"

#### Scenario: Shared link
- **WHEN** a user opens `/project/<id>` of a project in "Work" on a device currently in "Personal"
- **THEN** the project opens in Work

### Requirement: Workspace membership and roles
A workspace SHALL have exactly one `owner` (its creator until transferred) and any number of members with the role `admin` or `member`. In a workspace the user created, the owner and admins SHALL add an existing account by its exact email and change roles; the owner SHALL transfer ownership to a member and delete the workspace; any member but the owner SHALL leave, and the leave confirmation SHALL name the top-level projects they own in the workspace, which stay theirs and show in their default workspace; admins SHALL remove members, the owner anyone but themselves. Adding by email SHALL follow the project-sharing rule "Membership invitations for strangers": an account that already shares a shared project or a created workspace with the caller is added at once (201), and any other address, with or without an account, answers 202 `{pending: true}` and becomes an invitation the person accepts or declines, listed as `pending` to the workspace's owner and admins. The owner of an agent account SHALL add it at once, by its address or by its id (`userId`, accepted for one's own agent account only; any other id answers 404 `user_not_found`), since an agent cannot accept an invitation; an open invitation for an account that is added SHALL be removed. The default workspace of an account SHALL have that account as its only member and SHALL accept no members. Membership SHALL be visible to every member and cached on each device; a device SHALL adopt the server's list on every sync. Removing a member SHALL also remove every project grant they hold in that workspace, directly or through its groups, with the effects of removal from those projects.

#### Scenario: Add by email
- **WHEN** the owner of "Family" adds `bob@example.com`, an existing account that already shares a project with the owner, as `member`
- **THEN** Bob is listed in Family's members on every member's devices after sync, Bob's devices receive the workspace, and Bob's sidebar offers Family in its switcher

#### Scenario: Add a stranger by email
- **WHEN** the owner of "Family" adds `dan@example.com`, an existing account that shares nothing with the owner
- **THEN** the response is 202 `{pending: true}`, Dan is not a member, Family's member list shows Dan's address as pending to the owner and admins, and Dan becomes a member only after accepting

#### Scenario: Unknown email
- **WHEN** a member is added by an email with no account on this server
- **THEN** the response is the same 202 `{pending: true}` as for a stranger with an account, and does not reveal any account's existence

#### Scenario: Member of the default workspace
- **WHEN** a user tries to add someone to their default workspace
- **THEN** the response is 409 `default_workspace` and nothing changes

#### Scenario: Member cannot manage
- **WHEN** an account with the role `member` adds, removes or changes the role of a member, cancels an invitation, or creates a group
- **THEN** the response is 403 `forbidden`

#### Scenario: Remove a member who holds grants
- **WHEN** an admin removes Carol from "Family", where Carol was a direct editor of "Trip" and a member of the group "Adults" that is on "House"
- **THEN** Carol is no longer a member of Trip or House, her devices purge both projects on their next sync, her queued operations for them are refused, and the other members' data is unchanged

#### Scenario: Owner leaves
- **WHEN** the owner of a workspace tries to leave it
- **THEN** the response is 409 `owner_must_transfer`

#### Scenario: Transfer
- **WHEN** the owner transfers "Family" to Bob
- **THEN** Bob is the owner, the previous owner is an admin, both see the change after sync, and the ownership of the projects in the workspace is unchanged

#### Scenario: Delete a workspace
- **WHEN** the owner deletes "Family", which holds projects shared with two members
- **THEN** the response is 409 `workspace_not_empty` naming the count of projects and members until the projects are moved or deleted and the members removed, and deleting an empty workspace answers 204 and removes it from every device after sync

#### Scenario: Non-member
- **WHEN** an account that is not a member requests a workspace, its members or its groups
- **THEN** the response is 404 `not_found` that does not reveal the workspace's existence

#### Scenario: Deactivated or deleted account
- **WHEN** an account that is a member of three workspaces is deleted by the server owner
- **THEN** it is removed from every workspace and every grant, its default workspace and its personal data are deleted with it, and a workspace it owned is transferred to its oldest admin or, without one, deleted when empty and otherwise kept with the server owner as its owner

#### Scenario: Owner adds their agent
- **WHEN** the owner of "Family" adds their new agent account, which shares nothing with them yet, by its address or by its id
- **THEN** the response is 201, the agent is a `member` of Family, and no invitation is pending

#### Scenario: Leave with own projects
- **WHEN** Ada, a member of "Club", owns the project "Garden plan" there, has "Club rota" shared with her there, and chooses Leave
- **THEN** the confirmation says the projects shared with her leave her devices and lists "Garden plan" as staying hers in her default workspace, and after she leaves "Garden plan" shows in that workspace

### Requirement: A created workspace is a closed directory
In a workspace the user created, a project in that workspace SHALL be shareable only with members and groups of that workspace: adding anyone else to the project, or accepting a project invite link to it from an account outside the workspace, SHALL be refused, and adding an address by email that is not in the directory SHALL answer 409 `not_in_workspace` whether or not an account has it. The owner of an agent account who owns or administers the workspace and adds the agent by id to one of its projects SHALL add it to the workspace as a `member` first, so the agent joins both at once. The assignee picker, the mention completion and the "add member" picker in such a project SHALL offer only the workspace's members, by name, from the local cache. In the default workspace, projects SHALL keep the rule of project sharing: any account on the server can be added by its exact email, at once when it already shares something with the caller and otherwise after accepting an invitation. A member of a shared project who is not a member of the project's workspace SHALL see the project in their default workspace, so a project shared before this change, or moved later, stays reachable for everyone on it.

#### Scenario: Share with an outsider
- **WHEN** the owner of "Website" in "Work" adds `dan@example.com`, an account that is not a member of Work, or `nobody@example.com`, an address without an account
- **THEN** both responses are 409 `not_in_workspace` and nobody is added or invited

#### Scenario: Picker lists the directory
- **WHEN** an admin opens the share dialog of a project in "Work", which has eight members
- **THEN** the people picker lists those eight by name and avatar, filterable by typing, without an email field, and works offline from the cache

#### Scenario: Default workspace keeps today's rule
- **WHEN** a user adds `bob@example.com`, with whom they already share a project, to another project in their default workspace
- **THEN** Bob is added at once, and Bob sees the project in his own default workspace

#### Scenario: Invite link from outside
- **WHEN** an account that is not a member of "Work" accepts a project invite link to a project in Work
- **THEN** the response is 409 `not_in_workspace`, nobody is added, and the invite screen says "Ask the workspace owner to add you first"

#### Scenario: Legacy share after a move
- **WHEN** Alice moves "Trip", shared with Bob, from her default workspace into "Family", of which Bob is not a member
- **THEN** Bob keeps seeing Trip in his default workspace with every task, and Alice sees it in Family

#### Scenario: Agent switched on for a project of a created workspace
- **WHEN** the owner of "Family" switches their agent account on for "Groceries", a project in Family, and the agent is not a member of Family
- **THEN** the agent becomes a `member` of Family and an editor of Groceries at once, and anyone else's agent named the same way still answers 404 `user_not_found`

### Requirement: Groups
A workspace's owner and admins SHALL create, rename and delete groups and change their members, each group having a name of 1 to 60 characters unique in the workspace ignoring case, and members who are members of the workspace. Groups and their members SHALL be visible to every member of the workspace and cached on devices. A project in the workspace SHALL be shareable with a group through one grant with one role (`viewer`, `editor` or `admin`), and the share dialog SHALL list the workspace's groups beside its people. A person's effective role on a project SHALL be the highest of their direct grant and the grants of their groups. Changing a group's members or deleting a group SHALL change the effective membership of every project the group is on, with exactly the effects adding or removing a member has today, and SHALL write no operation.

#### Scenario: Share with a group
- **WHEN** the owner of "House" shares it with the group "Adults" (Alice, Bob, Carol) as `editor`
- **THEN** all three are editors of House, each sees it after their next sync with "via Adults" in the member list, and the project's history is replayed to the devices of those who were not members before

#### Scenario: Join a group
- **WHEN** an admin adds Dan to "Adults"
- **THEN** Dan becomes an editor of every project Adults is on, his devices receive them on their next sync, and no operation is written

#### Scenario: Leave a group with a direct grant
- **WHEN** Carol, a direct `viewer` of House and an `editor` through Adults, is removed from Adults
- **THEN** Carol is a viewer of House, her devices show it read-only after their next sync, and an edit she queued offline is refused with reason `forbidden`

#### Scenario: Highest role wins
- **WHEN** Bob is a direct `admin` of House and Adults is on House as `viewer`
- **THEN** Bob's effective role is `admin`, shown with both sources in the member list

#### Scenario: Delete a group
- **WHEN** the owner deletes "Adults", which is on House and Trip
- **THEN** members who had no other grant on those projects are removed from them and their devices purge the projects on their next sync, members with a direct grant keep that role, and the owner is never affected

#### Scenario: Duplicate group name
- **WHEN** an admin creates "adults" while "Adults" exists in the workspace
- **THEN** the response is 409 `group_exists`

#### Scenario: Member outside the workspace
- **WHEN** an admin adds to a group an account that is not a member of the workspace
- **THEN** the response is 409 `not_in_workspace` and the group is unchanged

#### Scenario: Group member list offline
- **WHEN** a member opens the share dialog of a project without a network
- **THEN** the groups and their members are listed from the cache and the grant controls are disabled with an explanation

### Requirement: Workspace invite links
The owner and admins of a created workspace SHALL create single-use links through `POST /api/v1/workspaces/{id}/invites` with role `member` or `admin` (`admin` only for the owner), an optional email and an expiry of 1 to 720 hours (default 168), optionally sent by email when outgoing email is configured; list them through `GET` and revoke through `DELETE .../invites/{inviteId}`. `GET /api/v1/workspace-invites/{token}` SHALL need no authentication and return the inviter's name, the workspace name, the role, the bound email, the expiry and whether an account may be created, with the same 404 for every invalid case. `POST .../accept` SHALL add the signed-in account; an account may be created through the link only when its creator is the server owner or an admin, when open sign-up is on, or when the owner's "Members can invite new people with project links" setting is on. Secrets SHALL be stored only as hashes, never logged or audited, and creation SHALL be limited to 20 per creator per hour with preview and acceptance rate limited per address like project invite links.

#### Scenario: Create and accept
- **WHEN** the owner creates a `member` link for "Family" and Bob, signed in, accepts it
- **THEN** Bob is a member of Family, the link is spent, and both their devices are woken to sync

#### Scenario: Already a member
- **WHEN** a member of the workspace accepts a link to it
- **THEN** the response is 409 `already_member` and the link stays pending

#### Scenario: Account created through the link
- **WHEN** an anonymous visitor opens a link created by the server owner on a server with closed sign-up
- **THEN** the acceptance screen offers registration, and the new account is a member of the workspace and has its own default workspace

#### Scenario: Member cannot create links
- **WHEN** an account with the role `member` in the workspace posts to the invites route
- **THEN** the response is 403 `forbidden`

#### Scenario: Limited token
- **WHEN** a `read` or `agent` token posts to the invites route
- **THEN** the response is 403 `insufficient_scope`

#### Scenario: Rate limit
- **WHEN** one account creates a 21st workspace link within an hour
- **THEN** the response is 429 `rate_limited`

### Requirement: Moving projects and tasks between workspaces
The owner of a project SHALL move it to another of their workspaces from the project's menu ("Move to workspace…"), which SHALL write one `workspace_id` operation on the project, and for a sub-project also `parent_id` null so it becomes a top-level project of the target (a sub-project follows its root's workspace); its sections, fields and tasks follow without any operation, and labels on its tasks are re-matched by name to labels of the target workspace (a label with that name is reused, otherwise created there) as one batch with Undo. For a shared project only the owner may write `workspace_id`; the server SHALL refuse it from admins and editors. A task without a project SHALL be moved by choosing another workspace's "No project" or project in its project picker, which lists every workspace's projects grouped by workspace with the current workspace first. Move to project in a task's Actions menu (right-click, touch hold, the row's More button, `.` and the selection bar) SHALL list the same projects, grouped the same way, for one task or several: a project of another workspace SHALL be reviewed and moved to as any project, and another workspace's "No project" SHALL move the tasks to that workspace's Inbox at once as one batch with Undo, changing only their workspace (a task leaves its project or its parent) and keeping their dates. Moves work offline and converge like any operation.

#### Scenario: Move a project
- **WHEN** the owner moves "Garden" with 12 tasks carrying "errand" from "Personal" to "Family", which has no "errand" label
- **THEN** Garden and its 12 tasks appear in Family, an "errand" label exists in Family and the 12 tasks carry it, Personal's "errand" is unchanged, and Undo puts everything back

#### Scenario: Move a sub-project
- **WHEN** the owner moves "Acme", a sub-project of "Clients" in Personal, with its own sub-project "Launch", to "Work"
- **THEN** Acme leaves Clients and becomes a top-level project of Work, Launch and their tasks go with it, Clients stays in Personal, and Undo puts Acme back under Clients

#### Scenario: Admin cannot move a shared project
- **WHEN** an admin of a shared project submits a `workspace_id` operation for it
- **THEN** the operation is refused with reason `forbidden` and the project stays where it was for everyone

#### Scenario: Move an Inbox task
- **WHEN** the user opens the project picker on a task in Personal's Inbox and picks "No project" under "Work"
- **THEN** the task's `workspace_id` becomes Work's id, it leaves Personal's Inbox and appears in Work's Inbox, offline too

#### Scenario: Move ticked tasks to another workspace's Inbox
- **WHEN** the user ticks two tasks in Personal, one in the Inbox with a date and one in "Home", opens their Actions menu, chooses Move to project and picks "No project" under "Work"
- **THEN** both tasks leave Personal and appear in Work without a project, the dated one keeps its date, the toast says "Moved to Work", and Undo puts both back, offline too

#### Scenario: One workspace
- **WHEN** the account has one workspace and the user opens Move to project from a task's menu
- **THEN** the list shows "No project" and the projects with no workspace headings

#### Scenario: Move offline
- **WHEN** the device is offline and the user moves a project to another workspace
- **THEN** the sidebar reflects the move at once and the operations are uploaded when the network returns

### Requirement: Workspace routes
The API SHALL expose `GET`/`POST /api/v1/workspaces`, `GET`/`PATCH`/`DELETE /api/v1/workspaces/{id}`, `POST .../leave`, `POST .../transfer`, `GET`/`POST .../members`, `PATCH`/`DELETE .../members/{userId}`, `DELETE .../member-invitations/{invitationId}`, `GET`/`POST .../groups`, `PATCH`/`DELETE .../groups/{groupId}`, `PUT`/`DELETE .../groups/{groupId}/members/{userId}`, and the invite routes above. All SHALL require a session or a `full` or `admin` token, apply the role rules above, return the JSON error envelope on failure, and be refused with 403 `demo_restricted` on a demo instance before authentication (except the anonymous preview, which answers 404 there). The workspace and its member list SHALL carry `pending`, the open invitations, for the owner and admins only. Project group grants SHALL go through `POST /api/v1/projects/{id}/grants` and `PATCH`/`DELETE .../grants/{groupId}` with the project's member-management rules. Every membership, role, group, invitation and transfer change SHALL be recorded as an audit event carrying ids only.

#### Scenario: List workspaces
- **WHEN** a user who owns "Personal" and "Work" and is a member of "Family" lists workspaces
- **THEN** the response lists the three with the user's role on each, each with its members and groups, the default workspace marked `default: true`

#### Scenario: Read token
- **WHEN** a `read` token posts to any workspace write route
- **THEN** the response is 403 `insufficient_scope`

#### Scenario: Demo
- **WHEN** a demo account posts to `/api/v1/workspaces`
- **THEN** the response is 403 `demo_restricted`

#### Scenario: Audit without content
- **WHEN** an admin adds Bob to a group
- **THEN** an audit event `workspace.group_member_added` is recorded with the workspace, group and user ids and never the names

### Requirement: Limits
An account SHALL own at most 20 workspaces; a workspace SHALL have at most 200 members and 50 groups; a group at most 100 members. A request that would exceed a limit SHALL be refused with 409 `limit_reached` naming the limit. In host mode the operator SHALL be able to lower each limit per tenant, with host-wide defaults, under the existing per-tenant limits.

#### Scenario: Too many workspaces
- **WHEN** a user who owns 20 workspaces creates another
- **THEN** the response is 409 `limit_reached` naming the workspace limit

#### Scenario: Tenant limit
- **WHEN** a host operator sets a tenant's members-per-workspace limit to 10 and a workspace there has 10 members
- **THEN** adding an eleventh answers 409 `limit_reached`, and reads and sync keep working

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

### Requirement: Sync delivers workspaces in a fixed number of queries
Every sync response SHALL carry the caller's workspaces (id, name, icon, colour, default flag, role, owner, features), the members of each (id, name, role) and the groups of each (id, name, member ids), read with a fixed number of queries however many workspaces, members and groups the caller has, in a stable order (workspaces by id, members owner first then by role and name, groups by name). Devices SHALL replace their cached lists with the response's on every exchange. The wake-up channel SHALL carry no workspace content; a membership, group or features change SHALL wake the devices of every affected account to sync.

#### Scenario: Three queries
- **WHEN** a user who belongs to 15 workspaces with 300 members and 40 groups in all syncs
- **THEN** the workspaces, members and groups are read with three queries, not one per workspace

#### Scenario: Woken on a change
- **WHEN** Bob is added to "Family" from Alice's device
- **THEN** Bob's open devices are woken, sync, and show Family in their switcher without a reload

#### Scenario: Features arrive with the workspace
- **WHEN** Alice switches Focus off in Family
- **THEN** Bob's open devices are woken, sync, and cache Family with `features.focus` false

### Requirement: Group mentions
In a comment or in a task's notes on a task of a shared project in a created workspace, a member SHALL be able to mention a group of that workspace as `@` followed by the group's name without spaces. The mention completion SHALL offer, after the people, the groups of the task's workspace that reach at least one other member of the project, each marked as a group with the number of people it reaches. A group mention SHALL be stored as the entry `group:<group id>` in the comment's `mentions` or the task's `note_mentions`, beside the account ids, so that no operation field is added. The server SHALL keep such an entry only when the group exists in the project's workspace and the writer is a member of that workspace, and SHALL drop it otherwise, like the mention of a non-member. When it notifies, the server SHALL expand each newly listed group to its current members who are members of the task's project, never anyone else. Each person SHALL get at most one notification per change, however many times they are reached, never the author. A person reached only through a group SHALL be told the group's name. A person already reached by the previous value SHALL not be notified again by an edit. Mentions written by an AI assistant SHALL notify nobody. A group mention SHALL render as a chip with the group icon in the thread and in the notes, offline too, from the cached directory. Group ids SHALL be plaintext like account ids for an encrypted account, while the text stays encrypted. Mentions SHALL work offline: the comment or note is written at once and the server filters and notifies when it arrives. The stored lists SHALL converge by last-writer-wins like any field.

#### Scenario: Mention a group in a comment
- **WHEN** Alice writes "@Adults the fence is done" on a task of House, shared with the group Adults (Alice, Bob, Carol) in Family, and picks Adults in the completion
- **THEN** the comment's `mentions` holds `group:<Adults' id>`, and Bob and Carol each receive one notification reading "Alice mentioned Adults on Paint the fence" after their next sync, while Alice receives none

#### Scenario: Only people who can see the task
- **WHEN** Alice mentions the group Adults on a task of Trip, a project shared with Bob but not with Carol, who is in Adults
- **THEN** Bob is notified, and Carol is not notified and learns nothing about the comment

#### Scenario: Mentioned twice
- **WHEN** a comment mentions `@Bob`, `@Adults` and `@Parents`, and Bob is in both groups
- **THEN** Bob receives exactly one notification, the one for the direct mention

#### Scenario: Group from another workspace
- **WHEN** a device submits a comment on a task in Family whose `mentions` holds the id of a group of Work
- **THEN** the entry is dropped from the stored list, the comment is stored, and nobody is notified through that group

#### Scenario: Personal task
- **WHEN** a user mentions a group on a task in their Inbox
- **THEN** the stored list is empty and nobody is notified

#### Scenario: Group mention in notes
- **WHEN** Bob types `@Adults` in the notes of a task of House, picks the group and the note saves
- **THEN** the task's `note_mentions` holds the group's entry, Alice and Carol are notified once each with the notes as the source, and a later edit of the notes that keeps the mention notifies nobody again

#### Scenario: Picker order
- **WHEN** Alice types `@a` in a comment on a task of House, where Anna is a member and the group Adults exists
- **THEN** the completion lists Anna first and Adults after the people, marked as a group of three people

#### Scenario: Offline
- **WHEN** Alice mentions Adults in a comment while offline and reconnects an hour later
- **THEN** the chip shows at once on her device, and Bob and Carol are notified after the comment reaches the server

#### Scenario: Older client
- **WHEN** a client from before this change shows a comment that mentions a group
- **THEN** it shows `@Adults` as text, sends no change to the mention list, and nothing else differs

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption mentions a group in a comment
- **THEN** the body stays ciphertext on the server, the group entry is stored in plaintext beside the ids, and the group's members are notified exactly as for an account without encryption

### Requirement: Moving a task out of its project keeps its workspace
When a task leaves its project for no project (moved to the Inbox by drag, by Move, through the API or by an agent tool), the move SHALL write, in the same batch, the `workspace_id` of the workspace the task was in (null for the default workspace) when its own value differs, so the task stays in that workspace's Inbox. It works offline and converges like the move itself; subtasks follow the task.

#### Scenario: Drag from a project to the Inbox
- **WHEN** the user is in "Work" and drags a task from the Work project "Unsorted" onto the Inbox
- **THEN** the task appears in Work's Inbox and in no view of the default workspace, on this device at once and on others after sync

#### Scenario: Default workspace
- **WHEN** a task of a project in the default workspace is moved to the Inbox
- **THEN** it appears in the default workspace's Inbox and no `workspace_id` operation is written

#### Scenario: Agent moves a task to the Inbox
- **WHEN** an agent calls `move_tasks` with `project_id: null` for a task of a Work project
- **THEN** the task's `workspace_id` becomes Work's id in the same change and it is listed in Work's Inbox

#### Scenario: API move to no project
- **WHEN** a script PATCHes `/api/v1/tasks/{id}` with `{"project_id": null}` for a task of a Work project
- **THEN** the task's `workspace_id` becomes Work's id in the same write

### Requirement: Moving a project to the top level keeps its workspace
When a project gets a new parent (dragged in the sidebar, moved with Move, through the API or by an agent tool), the move SHALL write, in the same batch, the `workspace_id` of the workspace the project is in (null for the default workspace) when its own value differs, so a sub-project that becomes a top-level project stays in that workspace. An account with one workspace SHALL write nothing extra. It works offline and converges like the move itself.

#### Scenario: Drag a sub-project to the top level
- **WHEN** the user is in "Work" and drags the sub-project "Acme" out of "Clients" to the top level
- **THEN** Acme stays in Work's sidebar as a top-level project, on this device at once and on others after sync

#### Scenario: Default workspace
- **WHEN** a sub-project of the default workspace is moved to the top level
- **THEN** it stays in the default workspace and no `workspace_id` operation is written

#### Scenario: API and agents
- **WHEN** a script PATCHes `/api/v1/projects/{id}` with `{"parent_id": null}`, or an agent calls `update_project` with `parent_id: null`, for a sub-project of a Work project
- **THEN** the project's `workspace_id` becomes Work's id in the same change

### Requirement: A project joins only its author's workspaces
A project's `workspace_id` operation SHALL be refused with reason `forbidden` unless its value is null, the author's default workspace, or a workspace the author is a member of. When the server decides which workspace a project belongs to (deleting a workspace, a created workspace's directory, group grants and mentions), it SHALL read the project's own record only: the shared project's scope, or the personal copy of an account that belongs to the named workspace. Offline devices converge: a refused move is dropped and the project stays where it was.

#### Scenario: Foreign workspace
- **WHEN** bob submits a `workspace_id` operation that puts his project in alice's workspace, of which he is not a member
- **THEN** the operation is refused with reason `forbidden` and alice can still delete her empty workspace

#### Scenario: Value written by an earlier version
- **WHEN** the database holds such a value from before the upgrade
- **THEN** the project does not count as part of alice's workspace

#### Scenario: Own workspace
- **WHEN** bob moves his project to a workspace he belongs to, or to his default workspace
- **THEN** the move is applied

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

### Requirement: A feature that is off is hidden in its workspace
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

### Requirement: Your look in a workspace
Settings → Workspaces → *a workspace* → General SHALL offer every member a section "Your look in *name*" with a Light theme row, a Dark theme row, a Background picture row, a Tab title row and a Reset action, shown once something is chosen, that drops every choice of the section. Each theme row SHALL list "Same as Appearance" first, then the themes of its kind that Settings → Appearance offers. The Background picture row SHALL offer "Same as Appearance", and choosing, changing and removing a picture of the workspace with Off, Veil or Header, under the rules of `appearance-preferences` "Background picture per device". The Tab title SHALL be 1 to 60 characters; empty means none.

While a workspace is the device's current one, its theme of a side SHALL replace Appearance's choice of that side, its picture SHALL replace Appearance's picture, and its tab title SHALL name the page in the browser tab (`app-shell` "Page changes are announced"); a choice left as "Same as Appearance" follows Appearance. Mode, accent, density and every other appearance preference SHALL stay Appearance's. In All workspaces the app SHALL use Appearance. Switching workspace SHALL apply the new look at once, without a reload, and a start of the app SHALL paint the last applied look before the first frame.

The theme choices and the titles SHALL be the person's own: written as operations on their preferences row, editable offline with effect at once, converging per field by last-writer-wins, included in the export, and never applied for another member of the workspace. A workspace's picture SHALL stay on the device like Appearance's. A choice naming a theme this device cannot apply SHALL read as Appearance's choice without writing an op. A stored entry for a workspace the device does not know SHALL be kept when the person writes the field.

#### Scenario: A dark theme for Work
- **WHEN** the person picks a dark palette as Dark theme in "Your look in Work", the mode is Dark and they switch from Personal to Work
- **THEN** the app shows that palette in Work and OpenTodo Dark again when they switch back to Personal

#### Scenario: Same as Appearance
- **WHEN** Work's Light theme is "Same as Appearance" and the person changes the light theme in Settings → Appearance
- **THEN** Work shows the new light theme too

#### Scenario: Not for other members
- **WHEN** the owner of Family picks a theme and a tab title in "Your look in Family"
- **THEN** another member of Family still sees their own appearance in Family

#### Scenario: Synced and offline
- **WHEN** the person sets Work's tab title offline on a laptop and the laptop later syncs
- **THEN** the laptop's tab says "Today – Work" at once, and their phone's installed app shows it after sync

#### Scenario: A picture for one workspace
- **WHEN** the person chooses a picture with Veil in "Your look in Work" and none in Appearance
- **THEN** Work shows the picture behind the whole app, Personal shows none, and the picture is on this device only

#### Scenario: All workspaces
- **WHEN** Work has its own theme and the person chooses All workspaces in the switcher
- **THEN** the app shows Appearance's themes and picture and the tab says "Today – OpenTodo"

#### Scenario: Reset
- **WHEN** the person chooses Reset at the end of the section
- **THEN** Work's themes, picture and tab title are dropped and Work looks like Appearance

#### Scenario: A theme that is gone
- **WHEN** Work's Dark theme names one of the person's own themes and that theme is deleted
- **THEN** Work shows Appearance's dark theme, and no op is written

#### Scenario: Older client
- **WHEN** a device with an app version before this change syncs an account whose workspaces have their own look
- **THEN** it shows Appearance in every workspace and writes nothing

### Requirement: All workspaces
With All workspaces chosen, the device SHALL show Today, Upcoming and the Calendar pages (Day, Week, Plan, Month, Year) over the tasks of every counted workspace (see "Choosing the workspaces in All workspaces"), each task's workspace decided by the workspace rules, with each view's own rules and filters unchanged. The sidebar SHALL list only these three destinations with their counts. In these views a task's project chip SHALL carry its workspace's mark before the project's name, and a task without a project SHALL show its workspace's name where the project would be; no row property SHALL be added. Changing a task there (completing, rescheduling, dragging to a day or slot, editing in the task panel) SHALL write the same operations as in its own workspace and SHALL never write `workspace_id`. Quick add SHALL file into the default workspace's Inbox unless the person picks a project. Opening a project, label, saved view, task page, notification or any other destination SHALL switch the device to that item's workspace under "Links and notifications across workspaces"; a destination without an item, such as the Inbox, SHALL switch to the default workspace; pages that belong to no workspace, such as Settings and Help, SHALL keep All workspaces; opening a task in the panel from a combined list SHALL NOT switch. On a phone the tab bar SHALL keep its tabs, and the Inbox tab SHALL carry no count dot in All workspaces. The choice SHALL be device state only, never synced and never an operation, so it works offline; a device whose account has one workspace SHALL open the default workspace instead, without a toast. The REST API, CLI, MCP, export and native widgets SHALL be unchanged.

#### Scenario: The day across workspaces
- **WHEN** Personal has 2 tasks due today, Family 3, and the user chooses All workspaces in Today
- **THEN** Today lists the 5 tasks in its usual groups, each Family task's project chip carries Family's mark, the header reads "All workspaces" and the sidebar shows Today, Upcoming and Calendar only

#### Scenario: Reschedule in the Week
- **WHEN** in All workspaces the user drags a Family task to Thursday 10:00 in the Week, offline
- **THEN** the task's date and time change locally at once, the task stays in Family, and the change reaches Family's other members after sync like any reschedule

#### Scenario: Quick add
- **WHEN** in All workspaces the user quick adds "Call the plumber today" without a project
- **THEN** the task lands in the default workspace's Inbox, due today, and All workspaces' Today lists it at once

#### Scenario: Leaving through a project
- **WHEN** in All workspaces the user opens the project chip "House" of a Family task
- **THEN** the device switches to Family, the project House opens and a toast reads "Switched to Family"

#### Scenario: The phone's tab bar
- **WHEN** on a phone in All workspaces the user taps the Inbox tab
- **THEN** the bar keeps its tabs, the device switches to the default workspace and its Inbox opens with a toast naming the workspace, and the Inbox tab carried no count dot before

#### Scenario: Concurrent edits
- **WHEN** one device in All workspaces completes a Family task while another member's device in Family renames it, both offline, and both sync
- **THEN** every device shows the task completed with the new name, as with any two edits of one task

### Requirement: Choosing the workspaces in All workspaces
Settings → Workspaces SHALL show, on the General tab of every workspace when the account has two or more, a switch "Show in All workspaces", on by default. The choice SHALL be the synced preference `user_prefs.all_workspaces_hidden`: a JSON array of the ids of the workspaces left out, written as one operation locally first so it works offline, reaches the account's other devices with sync and converges by last-writer-wins. A workspace not in the array SHALL be counted, so a new workspace starts counted. A value that is not such an array SHALL read as nothing hidden and SHALL not be rewritten until the person changes a switch. Ids of deleted or unknown workspaces SHALL be ignored on read and kept on write. When every workspace is left out, All workspaces SHALL show empty views with one line, "No workspace is shown here.", and a link to Settings → Workspaces.

#### Scenario: Leave out a workspace
- **WHEN** the user turns off "Show in All workspaces" for Work, offline
- **THEN** Work's tasks leave All workspaces' Today, Upcoming and Calendar at once, one `user_prefs` operation is queued, and the user's other devices hide them after sync

#### Scenario: A new workspace
- **WHEN** the user had left out Work and then creates "Club"
- **THEN** Club's tasks show in All workspaces, and Work's still don't

#### Scenario: Unknown ids survive
- **WHEN** the stored value names a workspace this device has not received and the user leaves out Family here
- **THEN** the written value holds both ids

#### Scenario: Malformed value
- **WHEN** the stored value is `"work"`
- **THEN** every workspace is counted, and the value is unchanged until the user changes a switch

### Requirement: Feature switches in All workspaces
In All workspaces a feature's destinations, palette commands and `g` keys SHALL show when at least one counted workspace allows it and the person's own switch, where one exists, is on; the Calendar pages SHALL show only the tasks of counted workspaces that have Calendar on. Each task's rows, menus and panel SHALL follow the switches of the task's own workspace, as when it is opened from a link. Calendar events SHALL be shown in All workspaces unless hidden under the key `"*"` of `user_prefs.calendars_hidden`, written by the "Calendars" menu while All workspaces is chosen with the rule of "Calendars shown per workspace", so a calendar hidden in All workspaces stays shown in every workspace and the reverse.

#### Scenario: Calendar off in one workspace
- **WHEN** Family has Calendar off, Personal has it on, and the user opens the Week in All workspaces
- **THEN** the Week shows Personal's scheduled tasks and none of Family's, while Today still lists Family's tasks due today

#### Scenario: Calendar off everywhere counted
- **WHEN** every counted workspace has Calendar off
- **THEN** All workspaces' sidebar shows Today and Upcoming only, and opening `/calendar` shows "Calendar is off in these workspaces."

#### Scenario: A task follows its own switches
- **WHEN** Family has Time tracking off and Work has it on, and the user opens a Family task's menu in All workspaces
- **THEN** the menu offers no Start timer, and a Work task's menu does

#### Scenario: Hide a calendar in All workspaces
- **WHEN** in All workspaces the user unchecks the calendar Holidays in the Calendars menu
- **THEN** Holidays' events leave All workspaces' views, they still show in Personal, and one `user_prefs` operation is queued with the `"*"` entry changed and every workspace's entry unchanged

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
