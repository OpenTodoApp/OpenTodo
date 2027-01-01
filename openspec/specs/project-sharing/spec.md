# project-sharing Specification

## Purpose
Lets a project owner share a project with other accounts on the same server, defines what the viewer, editor, admin and owner roles may do, and guarantees that every member's devices converge on the same state even when roles change while a member is offline. It also covers single-use project invite links that add a person to one project.

## Requirements

### Requirement: Project membership and roles
A project SHALL have exactly one `owner` and any number of members with the role `viewer`, `editor` or `admin`. A member's role SHALL come from a direct grant, from a grant to a group of the project's workspace they belong to, or from both, the highest role winning. The owner and admins SHALL be able to add an existing account as a member with a chosen role and to change a member's role, and to grant a group of the project's workspace a role. In a project of the account's default workspace an account is named by its exact email; in a project of a created workspace only members of that workspace may be added, named from the workspace's directory, and only its groups may be granted. Membership SHALL be visible to every member of the project, with the source of each member's role (direct, or the groups it comes from), and SHALL be cached on each device so it is available offline; a device SHALL adopt the server's membership on every sync so all devices converge on the same member list.

#### Scenario: Share with an existing account
- **WHEN** the owner adds `bob@example.com`, an existing account, as `editor` to a project in their default workspace
- **THEN** the project lists Bob as an editor, every member sees him in the member list after their next sync, and Bob's devices receive the project on their next sync

#### Scenario: Unknown email
- **WHEN** a member is added by an email that has no account on this server
- **THEN** the request is refused with a 404 `user_not_found` error, no invitation is created, and the response does not reveal any other account's email

#### Scenario: Role change while the member is offline
- **WHEN** an admin changes Bob from `editor` to `viewer` while Bob's device is offline
- **THEN** Bob's device keeps showing the project read-write until it syncs, and after the sync it shows the project read-only with the viewer role

#### Scenario: Outside the workspace
- **WHEN** the owner of a project in the created workspace "Work" adds an account that is not a member of Work
- **THEN** the request is refused with 409 `not_in_workspace` and nobody is added

#### Scenario: Role through a group
- **WHEN** the group "Adults" is granted `editor` on "House" and Carol, a member of Adults, has no direct grant
- **THEN** Carol is an editor of House, the member list shows her role as coming from Adults, and her devices receive the project on their next sync

### Requirement: Role permissions
A `viewer` SHALL read the project and its tasks. An `editor` SHALL additionally create, edit, complete and delete tasks in the project, and edit the project's note (`description` and `notes_doc`). An `admin` SHALL additionally rename, recolour and archive the project and manage members other than the owner. Only the `owner` SHALL delete the project, transfer ownership and change or remove admins.

#### Scenario: Viewer tries to edit
- **WHEN** a viewer's device submits an operation changing a task title in the shared project
- **THEN** the operation is rejected, the title stays as it was on every other member's device, and the viewer's device discards its local change

#### Scenario: Editor renames the project
- **WHEN** an editor submits an operation changing the project name
- **THEN** the operation is rejected and the name is unchanged for every member

#### Scenario: Admin manages members
- **WHEN** an admin changes a viewer to editor and removes another editor
- **THEN** both changes take effect, while the same admin changing the owner's role is refused with a 403 `forbidden` error

#### Scenario: Editor edits the project note
- **WHEN** an editor of a shared project changes its note and syncs
- **THEN** the server stores the note operations and every member sees the new note after their next sync

### Requirement: Writes are checked on the server
Every write SHALL be checked on the server regardless of what the client allowed, and a refused write SHALL leave the server state unchanged on every device.

#### Scenario: Viewer cannot edit the note
- **WHEN** a viewer's device submits a `description` or `notes_doc` operation for the shared project
- **THEN** the server refuses it with reason `forbidden`, the stored note is unchanged, and the viewer's device reverts to the server's value

### Requirement: Shared project reaches every member
Once a project is shared, its current state and the full history of its operations SHALL be delivered to each member's devices through the ordinary sync exchange, and operations written by any member SHALL reach every other member's devices. Members' concurrent and offline edits SHALL converge under the same per-field last-writer-wins rule as a single user's devices.

#### Scenario: New member catches up
- **WHEN** Bob is added to a project with 40 tasks and his device syncs
- **THEN** his device holds the project and all 40 tasks with the same field values as the owner's device, in the same sidebar position group as his own projects

#### Scenario: Two members edit offline
- **WHEN** Alice changes a task's due date offline and Bob changes the same task's priority offline, and both devices come back online
- **THEN** every member's device shows both the new due date and the new priority

#### Scenario: Owner's other devices are unaffected by sharing
- **WHEN** the owner shares a project from one device
- **THEN** the owner's other devices keep their cursor and existing data and simply begin to see members' edits on later syncs

### Requirement: Deterministic rejection of unauthorized operations
The server SHALL check each operation against the author's membership at the moment it is received, never against the operation's timestamp. A failing operation SHALL be refused individually, reported with its id and a reason, and never stored; the rest of the batch SHALL be applied. The device SHALL drop a refused operation from its outbox and restore the server's value for that field, so a member whose role changed while offline converges with everyone else.

#### Scenario: Downgraded while offline
- **WHEN** Bob edits five tasks offline, is downgraded to viewer before he reconnects, and then syncs
- **THEN** the five operations are reported as rejected with reason `forbidden`, Bob's device shows the server's values for those fields, and other members never see Bob's edits

#### Scenario: Mixed batch
- **WHEN** one request carries an operation on Bob's own personal task and an operation on a shared project he was removed from
- **THEN** the personal operation is applied, the other is rejected, and the response reports exactly one rejected id

#### Scenario: Rejection is repeatable
- **WHEN** a device resends a batch containing an already rejected operation because the previous response was lost
- **THEN** the outcome is identical: the operation is rejected again and nothing is stored

### Requirement: Leaving and removing members
Any member except the owner SHALL be able to leave. Admins SHALL be able to remove viewers and editors; the owner SHALL be able to remove anyone but themselves. After a departure the person's devices SHALL receive no more of the project's operations, SHALL purge the project and its tasks from local storage on their next sync, and their queued operations for it SHALL be rejected. Remaining members converge because a departure changes no project data.

#### Scenario: Member leaves
- **WHEN** Bob leaves a shared project
- **THEN** the project disappears from the sidebar of every one of Bob's devices after their next sync, its tasks are no longer in his local storage, and the project still exists unchanged for the other members

#### Scenario: Removed with queued edits
- **WHEN** Bob is removed while his device holds unsent edits to the project and the device then syncs
- **THEN** the edits are rejected, the project is purged from his device, and his personal data is untouched

#### Scenario: Owner cannot leave
- **WHEN** the owner tries to leave the project
- **THEN** the request is refused with a 409 `owner_must_transfer` error explaining that ownership must be transferred first

### Requirement: Owner transfer
The owner SHALL be able to transfer ownership to an existing member. After the transfer the previous owner SHALL become an admin and the new owner SHALL hold every owner right, including deleting the project. Ownership SHALL change only on the server, so all devices learn the new owner on their next sync and offline devices cannot create two owners.

#### Scenario: Transfer to an editor
- **WHEN** Alice transfers ownership of a project to Bob, currently an editor
- **THEN** Bob is the owner, Alice is an admin, and both see the new roles after their next sync

#### Scenario: Transfer to a non-member
- **WHEN** the owner names an account that is not a member of the project
- **THEN** the request is refused with a 400 `invalid_input` error and ownership is unchanged

### Requirement: Task scope is fixed by its project
A task SHALL belong to the sharing scope of its project: members see it in a shared project, only its owner sees it in the Inbox or an unshared project. Moving a task into another scope SHALL be a copy plus a soft delete of the original, so no operation changes who can see an existing task; the mover's own live comments SHALL be written again on the copy in the same batch, replies under their copied parent, and other people's comments, which only their authors may write, SHALL stay with the original. Only the owner SHALL delete a shared project, which soft-deletes it and its tasks for every member and copies open tasks into the owner's Inbox. All of this works offline and converges by last-writer-wins.

#### Scenario: Move a task out of a shared project
- **WHEN** an editor moves a task from a shared project to their personal Inbox
- **THEN** a new task with the same fields appears in their Inbox, the original is soft-deleted in the shared project for every member, and the move works while offline

#### Scenario: Scope change by direct operation
- **WHEN** a device submits an operation that sets a shared task's project to a project in another scope
- **THEN** the operation is rejected with reason `scope_change` and the task stays where it was for every member

#### Scenario: Owner deletes a shared project
- **WHEN** the owner deletes a shared project that has three open tasks
- **THEN** the project and its tasks are hidden on every member's devices after sync and the owner's Inbox lists copies of the three open tasks

#### Scenario: Comments follow the move
- **WHEN** a person who commented twice on a task in their Inbox moves it into a shared project
- **THEN** the moved task shows both comments, the reply still under the first, on every member's device after sync

### Requirement: Membership routes
The API SHALL expose list, add, change-role, remove and transfer routes under `/api/v1/projects/{id}/members` and `/api/v1/projects/{id}/transfer`, the cancel route `DELETE /api/v1/projects/{id}/member-invitations/{invitationId}`, and group grant routes `POST /api/v1/projects/{id}/grants` (`{groupId, role}`), `PATCH` and `DELETE /api/v1/projects/{id}/grants/{groupId}`, which follow the same role rules as adding, changing and removing a member. All of them SHALL require a valid session or API token, SHALL apply the role rules above, and SHALL return the JSON error envelope on failure. The add route SHALL answer 201 with the membership for an immediate add and 202 `{pending: true}` for an invitation (see "Membership invitations for strangers"). The member list SHALL carry, for each member, their effective role and `via`: an empty list for a direct grant alone, otherwise the ids and names of the groups the role comes from, and SHALL list the project's group grants with their roles; for owners and admins it SHALL also carry `pending`, the open invitations with their address, role and expiry, and cancelling one SHALL need the same role. Collection and export routes SHALL include the shared projects and tasks the caller is a member of, with the caller's effective role on each shared project.

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches any membership, invitation or grant route
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Non-member lists members
- **WHEN** an authenticated user who is not a member requests the member list of a project
- **THEN** the response is a 404 `not_found` error that does not reveal the project's existence

#### Scenario: Pending invitations only for managers
- **WHEN** an owner and an editor of a project with one open invitation request the member list
- **THEN** the owner's answer carries `pending` with the invited address and role, and the editor's answer carries no `pending`

#### Scenario: Cancel an invitation
- **WHEN** an admin cancels an open invitation, and an editor tries to cancel another
- **THEN** the admin gets 204 and the invitation is gone, and the editor gets 403 `forbidden`

#### Scenario: Export includes shared projects
- **WHEN** a member requests the export
- **THEN** the document includes the shared projects and their tasks, each shared project carrying the caller's role and the owner's id, alongside the caller's personal data

#### Scenario: Grant a group
- **WHEN** an admin posts `{"groupId":"<Adults>","role":"editor"}` to the project's grants route
- **THEN** the response is 201, the member list shows every member of Adults with `via` naming the group, and a group of another workspace answers 404 `not_found`

#### Scenario: Grant refused for the role
- **WHEN** an editor posts to the grants route, or an admin grants `admin` to a group
- **THEN** the editor gets 403 `forbidden`, the admin gets 403 `forbidden`, and no grant exists

### Requirement: Sharing in the client
The client SHALL mark shared projects in the sidebar, show the member list and roles from the project header, offer a share dialog to the owner and admins, and render the project read-only for viewers, all from the locally cached membership so it behaves the same offline. The share dialog SHALL list open invitations under "Waiting for an answer" with Cancel, and SHALL say after an add that became an invitation that the person gets an invitation to accept if they have an account. An invitation SHALL show in the notification list with Accept and Decline while it is unread, and in Settings → Account → Invitations while it is open. Every sharing action SHALL be reachable with the keyboard. After the user moves a project under a shared project, by a drag in the sidebar or with Move to, the move's toast SHALL offer "Share with them" when the parent has people the moved project lacks and the user may share the moved project: it SHALL add each of them with their role on the parent (the parent's owner as an admin), limited to the roles the user may grant, through the member route, so it needs a connection and converges like any membership change; nothing SHALL be shared without that choice (GitHub issue #3433).

#### Scenario: Viewer opens a shared project offline
- **WHEN** a viewer opens the app without a network and navigates to the shared project
- **THEN** the tasks are listed, the quick-add input and edit controls are disabled with a read-only notice, and the member list still shows

#### Scenario: Share dialog with the keyboard
- **WHEN** the owner presses the share shortcut in a project view, types the email of someone they already share a project with, picks a role and confirms
- **THEN** the member is added without any mouse interaction and appears in the member list

#### Scenario: Share with a stranger
- **WHEN** the owner adds the email of someone they share nothing with
- **THEN** the address appears under "Waiting for an answer" with its role and a Cancel button, and the dialog explains that an account with that address gets an invitation

#### Scenario: Accept from the notifications
- **WHEN** the invitee opens the notification list and chooses Accept on the invitation
- **THEN** the project appears in their sidebar after the sync that follows, and the notification is read without Accept and Decline

#### Scenario: Moved into a shared project
- **WHEN** the owner of "Garden" drags it into "Family", which is shared with Ana as an editor, and chooses Share with them in the toast
- **THEN** "Garden" is shared with Ana as an editor, and without the choice it stays private

### Requirement: Project invite link creation
The project's owner or an admin SHALL create a single-use link through `POST /api/v1/projects/{id}/invites` with role `viewer` or `editor` (`admin` only for the owner), an optional email and an expiry of 1–720 hours (default 168). The secret SHALL be returned once and stored only as a hash. With `"send": true`, an email and outgoing email configured, the server SHALL also mail the link to that address. Links are server-side data, never ops: they never sync and need a connection.

#### Scenario: Owner creates a link
- **WHEN** the owner posts `{"role":"editor"}` to the project's invites route
- **THEN** the response is 201 with the link's `id`, `role`, `expiresAt` and a `link` ending in `/invite/p/<secret>` that is never returned again

#### Scenario: Link sent by email
- **WHEN** the owner posts `{"role":"editor","email":"bob@example.com","send":true}` on a server with outgoing email
- **THEN** the response is 201 with the link and `sent: true`, bob@example.com receives a `project_invite` message naming the inviter and the project's role but not the project's name, and `project_invite.created` and `email.sent` are recorded

#### Scenario: Send without an email, unconfigured or failing
- **WHEN** `send` is true without an `email`, or outgoing email is not configured, or the message cannot be sent
- **THEN** the response is 400 `invalid_input`, 409 `smtp_disabled` or 502 `email_failed` respectively and no pending link remains

#### Scenario: Admin cannot grant admin
- **WHEN** a project admin creates a link with role `admin`
- **THEN** the response is a 403 `forbidden` error and no link exists

#### Scenario: Viewer, editor or stranger
- **WHEN** a viewer or editor of the project posts to the invites route, or a non-member does
- **THEN** the viewer or editor gets 403 `forbidden`, the non-member 404 `not_found`, and no link is created

#### Scenario: Anonymous or limited token
- **WHEN** a request without credentials, or with a `read` or `agent` API token, posts to the invites route
- **THEN** the response is 401 `unauthorized` or 403 `insufficient_scope` and no link is created

#### Scenario: Invalid input
- **WHEN** the body has an unknown role, `expiresInHours` outside 1–720 or an invalid `email`
- **THEN** the response is a 400 `invalid_input` error naming the field

### Requirement: Project invite link list and revocation
The project's owner and admins SHALL list its pending links through `GET /api/v1/projects/{id}/invites` (role, bound email, expiry, creator; never a secret) and revoke one through `DELETE /api/v1/projects/{id}/invites/{inviteId}`. Revocation takes effect on the server at once; no device holds links, so nothing has to converge.

#### Scenario: List pending links
- **WHEN** an admin lists the links after one was accepted and one revoked
- **THEN** only the still pending links are listed, each with role, email, expiry and creator name, and none carries a secret

#### Scenario: Revoke a link
- **WHEN** the owner deletes a pending link and someone opens it afterwards
- **THEN** the delete returned 204 and the preview answers 404 `invitation_invalid`

#### Scenario: Revoke refused
- **WHEN** an editor sends the delete, or the link was already accepted
- **THEN** the editor gets 403 `forbidden`, the accepted link answers 409 `invitation_spent`, and nothing changes

#### Scenario: Anonymous list
- **WHEN** a request without credentials lists or revokes links
- **THEN** the response is 401 `unauthorized`

### Requirement: Project invite link preview
`GET /api/v1/project-invites/{token}` SHALL need no authentication and SHALL return the inviter's name, the project name, the role, the bound email and the expiry, plus whether the link may create an account. It SHALL return no ids. Unknown, expired, revoked, used links, deleted projects and creators who lost the right SHALL all answer the same 404.

#### Scenario: Valid link
- **WHEN** an anonymous client previews a pending link
- **THEN** the response is 200 with `inviterName`, `projectName`, `role`, `email`, `expiresAt` and `canCreateAccount`

#### Scenario: Invalid link
- **WHEN** the link is unknown, expired, revoked, used, its project was deleted or its creator is no longer an owner or admin of the project
- **THEN** the response is a 404 `invitation_invalid` error with the same shape in every case

### Requirement: Joining a project with a link
A signed-in account SHALL join through `POST /api/v1/project-invites/{token}/accept` and become a member with the link's role. A bound email MUST match the account's case-insensitively. The creator's right to grant the role SHALL be checked at that moment. Membership and spending the link commit together; devices learn the membership on their next sync, as for any added member.

#### Scenario: Join while signed in
- **WHEN** Bob, signed in, accepts a pending editor link to Alice's project
- **THEN** the response is 200, Bob is an editor, the link is spent, and Bob's and Alice's devices are woken to sync and receive the project

#### Scenario: Already a member
- **WHEN** an existing member of the project accepts a link to it
- **THEN** the response is a 409 `already_member` error and the link stays pending

#### Scenario: Email binding
- **WHEN** a link bound to `a@example.com` is accepted by an account with another email
- **THEN** the response is a 403 `invitation_email_mismatch` error and the link stays pending

#### Scenario: Creator lost the right
- **WHEN** the admin who created a link was removed from the project or made an editor before the link is accepted
- **THEN** the response is a 404 `invitation_invalid` error and nobody is added

#### Scenario: Two acceptances race
- **WHEN** two accounts accept the same link concurrently
- **THEN** exactly one becomes a member and the other gets a 404 `invitation_invalid` error

#### Scenario: Anonymous accept
- **WHEN** a request without credentials posts to the accept route
- **THEN** the response is 401 `unauthorized`

### Requirement: Invite links in the share dialog
The share dialog SHALL offer the owner and admins an "Invite with a link" section: role, optional email and expiry, a created link shown once with a copy button and a notice, whether it can create accounts, and the pending links with revoke. When outgoing email is configured and an email is given, it SHALL offer "Send by email", on by default. Every action SHALL work with the keyboard. Offline, the controls SHALL be disabled with an explanation.

#### Scenario: Create and copy
- **WHEN** the owner creates a link in the share dialog
- **THEN** the link is shown with a copy button and a notice that it will not be shown again, and it appears in the pending list

#### Scenario: Create and send
- **WHEN** outgoing email is configured and the owner creates a link for bob@example.com with "Send by email" on
- **THEN** the dialog says the link was sent to bob@example.com, shows it once with its copy button, and lists it as pending

#### Scenario: Viewer sees no section
- **WHEN** a viewer or editor opens the member list
- **THEN** no "Invite with a link" section is shown

#### Scenario: Offline
- **WHEN** the dialog is opened without a network connection
- **THEN** creating and revoking are disabled and a message says invite links need a connection

### Requirement: Project invite acceptance screen
Opening `/invite/p/<token>` SHALL show the inviter, project, role and expiry. A signed-in person SHALL see "Join". Without a session the screen SHALL offer sign-in, after which it returns to the link, and account creation only when the preview allows it, else a note that an account is needed first.

#### Scenario: Signed-in join
- **WHEN** a signed-in person opens a valid link and selects Join
- **THEN** they become a member and the app opens the project

#### Scenario: New person may create an account
- **WHEN** an anonymous visitor opens a link whose preview allows account creation
- **THEN** the screen offers both sign-in and a registration form

#### Scenario: Account needed first
- **WHEN** an anonymous visitor opens a link whose preview does not allow account creation
- **THEN** the screen says they need an account on this server first and offers only sign-in

#### Scenario: Invalid or offline
- **WHEN** the preview answers `invitation_invalid`, or the device is offline
- **THEN** the screen says the link is no longer valid, or waits and retries when the network returns

### Requirement: Project invite link limits
Link creation SHALL be limited to 20 per creator per hour. Preview and acceptance SHALL be rate limited per client address in the sign-in window. Secrets SHALL never be logged or audited.

#### Scenario: Mass creation
- **WHEN** an account creates a 21st link within one hour
- **THEN** the response is a 429 `rate_limited` error

#### Scenario: Guessing links
- **WHEN** one address exceeds 10 previews, acceptances or sign-in attempts in a minute
- **THEN** further attempts in that window answer 429 `rate_limited`

### Requirement: Confirmed history replay
A device that announces the `backfill_ack` feature SHALL receive each page of a joined project's history with a marker and SHALL echo it in its next exchange once it applied the page; the server SHALL advance that device's replay progress only on the echo, so a page that never arrived is served again. Devices that do not announce the feature SHALL keep the previous behaviour.

#### Scenario: Lost replay page
- **WHEN** Bob's device is served a page of a newly joined project's history and the response is lost
- **THEN** its next exchange, which echoes no marker, receives the same page again, and the replay completes with every operation of the project's history

### Requirement: Memberships in a fixed number of queries
Listing a user's shared projects with their members, which every sync exchange does, SHALL take a fixed number of queries however many projects, workspaces or groups the user belongs to, and SHALL return the same projects and members in the same order (projects by id, members owner first, then by role and email). Effective membership (direct grants combined with group grants) SHALL be materialised on the server whenever a grant, a group or a workspace membership changes, in the same transaction, so that reading it, checking an operation, waking devices and listing assignable members never evaluate groups at read time. Membership is server-side data; nothing changes for offline devices, which receive the list on their next sync as before.

#### Scenario: Member of many projects
- **WHEN** a user who belongs to 20 shared projects syncs
- **THEN** their memberships are read with two queries, not one per project

#### Scenario: Member of none
- **WHEN** a user who belongs to no shared project syncs
- **THEN** the membership list is empty

#### Scenario: Group change is materialised once
- **WHEN** Dan is added to a group that is on 30 projects
- **THEN** his 30 effective memberships are written in that request's transaction, and his next sync reads them with the same two queries as any other member

### Requirement: Project id cannot be taken over
Sharing a project for the first time (adding a member or accepting an invite link to an unshared project) SHALL be refused when another account's personal scope holds a project with the same id. The member routes answer 409 `project_id_conflict`; invite acceptance answers 404 `invitation_invalid`. Nothing is shared and no scope is created. Each account keeps its own project and writes it as before, offline included.

#### Scenario: Squatted id
- **WHEN** bob creates a project whose id equals alice's unshared project and adds carol to it
- **THEN** the request fails with 409 `project_id_conflict`, no project scope exists, and alice still owns and edits her project

#### Scenario: Unique id
- **WHEN** alice shares a project whose id no other account uses
- **THEN** sharing works as before

### Requirement: Attachments move with a shared project
The first share SHALL move the attachments of the project's tasks into the project's scope, together with the tasks, sections, fields and comments, keeping op ids and sequence numbers. A server upgraded from an earlier version SHALL move, once at startup, the attachments that earlier shares left in the owner's personal scope, and members' devices SHALL replay that project's history so they receive them. Purging a task of a shared project then removes its attachments.

#### Scenario: Files added before sharing
- **WHEN** alice attaches a file to a task, then shares the project with bob
- **THEN** bob's devices receive the attachment and `GET` returns it for bob

#### Scenario: Project shared on an older version
- **WHEN** the server starts on a database where a shared project's attachments are still in the owner's personal scope
- **THEN** they move to the project's scope, attachments of personal tasks stay private, and a second start changes nothing

### Requirement: Membership invitations for strangers
Adding a member by email SHALL add an account at once only when the caller and that account already share a shared project or a created workspace. Otherwise `POST /api/v1/projects/{id}/members` SHALL answer `202 {pending: true}` the same way whether or not an account has that address, SHALL store a pending invitation that expires after 14 days (for an unknown address a placeholder that never notifies anyone), and SHALL notify an existing account in the app and, with outgoing email on, by an email sent after the answer that names the inviter and the role but not the project. At most 50 invitations SHALL be open per project (409 `limit_reached`), and each add by email SHALL count against the existing hourly add limit. Asking again for an open invitation SHALL update its role without a second notification, except that a placeholder whose address now names an account SHALL become that account's invitation and SHALL be announced like a new one, in the app and by email, with the same answer and with its creation and expiry unchanged, so the pending list looks the same whether or not the address gained an account; asking again after the person declined SHALL answer 202 and store nothing until the declined invitation would have expired.

The invitee SHALL list, accept and decline their open invitations (`GET /api/v1/me/member-invitations`, `POST /api/v1/me/member-invitations/{id}/accept`, `POST /api/v1/me/member-invitations/{id}/decline`), each requiring a session or a `full` or `admin` token and refused on a demo instance. Accepting SHALL add the membership through the same path as an immediate add, with the inviter as the acting member, after checking that the inviter is active and may still grant the role on a live project; otherwise it SHALL answer 410 `invitation_stale` and drop the invitation. An id that is not one of the caller's open invitations SHALL answer 404 `not_found`. Answering or cancelling an invitation SHALL mark its notification read. Invitations are server state, never synced; answering needs a connection, and the project reaches the invitee's devices by the usual membership sync once accepted, converging like any membership change.

#### Scenario: Stranger is asked
- **WHEN** a project owner adds by email an account with which they share no project or workspace
- **THEN** the answer is 202 `{pending: true}`, the account is not a member, and it sees an invitation in its notifications and in Settings with Accept and Decline

#### Scenario: Unknown address
- **WHEN** a project owner adds an address that has no account
- **THEN** the answer is the same 202 `{pending: true}`, the pending list shows the address like any other invitation, and nobody is notified

#### Scenario: Co-member added at once
- **WHEN** a project owner adds by email an account that is already a member of another shared project of theirs
- **THEN** the answer is 201 and the account is a member, as before

#### Scenario: Accept
- **WHEN** the invitee accepts while the inviter is still an owner or admin of the project
- **THEN** the answer is 200, the invitee becomes a member with the invited role, and the project appears on their devices after the next sync

#### Scenario: Decline
- **WHEN** the invitee declines and the owner adds the same address again the next day
- **THEN** the decline answers 204, nobody becomes a member, the repeated add answers 202 and no new invitation or notification is created

#### Scenario: Stale invitation
- **WHEN** the invitee accepts after the inviter lost the admin role
- **THEN** the answer is 410 `invitation_stale` and no membership is created

#### Scenario: Someone else's invitation
- **WHEN** an account accepts or declines an invitation id that was sent to another account
- **THEN** the answer is 404 `not_found` and nothing changes

#### Scenario: Anonymous or read token
- **WHEN** a request without credentials, or with a `read` or `agent` token, calls an invitation route
- **THEN** the response is 401 `unauthorized` or 403 `insufficient_scope` and nothing changes

#### Scenario: Demo instance
- **WHEN** a demo visitor calls an invitation route
- **THEN** the response is 403 `demo_restricted`

#### Scenario: Asked before the account could be found
- **WHEN** a project owner adds an address before it names an account, the person then signs up, signs on or confirms that address, and the owner adds the address again
- **THEN** the answer is the same 202 `{pending: true}`, the person sees the invitation in their notifications and in Settings and, with outgoing email on, receives the invitation email; the pending list shows the same dates and the same fields as for an address that still has no account; adding the address a third time sends neither again

### Requirement: An entity id names one entity on the server
The ids of projects, tasks, sections, custom fields, comments, attachments, time entries and automation rules SHALL be unique on the server. An operation for an id that exists SHALL be applied in the scope where the entity lives, with the author's permission checked there. An operation for an id that exists only in a scope the author cannot see SHALL be refused with reason `forbidden`, like any write the author may not make: nothing is created, no server value is handed back, and the rest of the batch is applied. A batch whose `project_id` places a stored task, section or custom field in another scope SHALL have every operation for that entity refused with reason `scope_change`. Labels, saved views, reminders, places, reviews and preferences stay per account. These rules are checked when an operation is received, for every write path (sync, REST, CalDAV, import, AI agent tools, calendar and issue sync, email, automation rules), so offline devices converge: the refused operations are dropped from the outbox and the entity stays unchanged for everyone.

Where data written by an earlier version holds one id in several scopes, the entity SHALL belong to the copy with the earliest operation among the scopes the reader can see, for reads and writes alike, and a write to a younger copy SHALL be refused when an older copy the author cannot see is in a scope that shares a member with it. Purging one copy SHALL not remove reminders that an account keeps on its own copy. Copies in scopes without a common member keep working for their owners.

#### Scenario: Private task id reused in a shared project
- **WHEN** bob, who shares a project with alice, learns the id of alice's private Inbox task and submits operations creating a task with that id in the shared project
- **THEN** the operations are refused with reason `forbidden` and no server value, alice's task is unchanged, her later edits stay in her personal scope, bob's devices never receive it, and bob cannot purge it

#### Scenario: Every kind of entity
- **WHEN** bob submits a project, section, custom field, comment, attachment, time entry or automation rule whose id is one of alice's private entities
- **THEN** each is refused with reason `forbidden` and alice's entity stays only in her personal scope

#### Scenario: Labels stay per account
- **WHEN** bob creates a label whose id is the id of one of alice's labels
- **THEN** both accounts keep their own label

#### Scenario: Derived id created first
- **WHEN** bob creates a task in the shared project with the id alice's device will use for the next occurrence record of her private recurring task, and alice's device then submits that record in her Inbox
- **THEN** every operation of the record is refused with reason `scope_change` and bob's task receives none of alice's fields

#### Scenario: Copy left by an earlier version
- **WHEN** the database holds alice's private task and a copy with the same id that bob created in their shared project before the upgrade
- **THEN** alice is shown and edits her own task, her edits stay in her personal scope, bob's writes to the copy are refused, and a purge of bob's copy keeps alice's reminders

#### Scenario: Two accounts imported the same file
- **WHEN** two accounts that share no project hold the same task id from importing the same export before the upgrade
- **THEN** each keeps editing their own copy

### Requirement: Adding people by email is limited and recorded
Adding a person to a project (`POST /api/v1/projects/{id}/members` with `email`) or to a workspace (`POST /api/v1/workspaces/{id}/members`) by email SHALL count toward a budget of 30 attempts per acting account per hour, shared by both routes and counted whether or not an account has that email, after the caller's right to add members was checked. Over the budget the server SHALL answer 429 `rate_limited` and look nothing up. Adding a member of a created workspace's directory by account id does not count. Every successful project add SHALL be recorded in the audit log as `project.member_added` with the actor, the added account as target, the project id and the role, never an email or a name. Membership is server state, not synced through the operation log; the share dialog needs a connection.

#### Scenario: Probing for accounts
- **WHEN** a project owner tries 30 unknown email addresses within an hour and then adds an existing account
- **THEN** each unknown address answers 404 `user_not_found` and the last request answers 429 `rate_limited` without adding anyone

#### Scenario: Another account's budget
- **WHEN** one account has used up its budget and another account adds a member to its own project
- **THEN** the other account's request succeeds

#### Scenario: Recorded add
- **WHEN** the owner adds an existing account as an editor
- **THEN** the audit log has a `project.member_added` event with the owner as actor, the account as target and `project_role` `editor`

#### Scenario: Limited token
- **WHEN** a `read` or `agent` token tries to add a member
- **THEN** the response is 403 `insufficient_scope`, as for any write those tokens may not make

### Requirement: Routines in shared projects
A shared project's routines (`routines` "Routines of a shared project") SHALL follow the role permissions: a viewer reads them and their runs; an editor additionally creates, edits, turns on and off and deletes them and undoes their runs; an admin and the owner as an editor. Membership changes SHALL apply to them: the first share relabels them with the project's tasks, leaving, removal and a change to viewer pause the routines that run as that person, and purging the project removes them. Routines SHALL never change membership, roles or sharing.

#### Scenario: Editor creates a routine
- **WHEN** an editor of a shared project creates a routine in it
- **THEN** the server accepts the operations and every member sees the routine after their next sync

#### Scenario: Viewer cannot turn it on
- **WHEN** a viewer's device submits `enabled: true` for a routine of the project
- **THEN** the operation is rejected and the routine stays off for every member

### Requirement: Role names as labels are capitalised
Where a role stands alone as a label (an option of a role select, a role chip or badge, the count beside a shared project's name) it SHALL be shown capitalised from the message catalog ("Editor", "Viewer", "Admin"), in the interface language; inside a sentence it SHALL stay lowercase ("Revoke the editor link").

#### Scenario: The Share dialog
- **WHEN** the owner opens a project's Share dialog
- **THEN** the role select offers "Editor" and "Viewer", each member's role chip reads "Editor" or "Viewer", and in German they read "Bearbeiter" and "Betrachter"

### Requirement: Sharing a project with its sub-projects
Adding a member or granting a group on a project SHALL optionally include its sub-projects, and removing a member or a group grant SHALL optionally include them too. The sub-projects included SHALL be the live projects below the project at any depth that the actor can see (their own, and the shared projects they are a member of) and on which the actor may make the same change under the role rules. A sub-project another account keeps private SHALL never be changed, counted or named to the actor. An unshared sub-project the actor owns SHALL be shared as part of the change. The project and every included sub-project SHALL change in one transaction, each authorized as if the change were made on it alone. An included add SHALL never lower a role a person already holds on a sub-project. An included remove SHALL remove only that person's direct grant or that group's grant, never the owner, and access through another group SHALL stay. Each sub-project SHALL remain a separately shared project afterwards. A sub-project created or moved under the project later SHALL stay private until shared. The routes `POST /api/v1/projects/{id}/members`, `POST /api/v1/projects/{id}/grants`, `DELETE /api/v1/projects/{id}/members/{userId}` and `DELETE /api/v1/projects/{id}/grants/{groupId}` SHALL take `subprojects` (a boolean in the body, or a query parameter on the deletes) and SHALL answer, beside their usual result, the sub-projects that changed and those skipped with a reason (`forbidden`, `already_member`, `not_in_workspace`, `project_id_conflict`, `encrypted`, `owner_must_transfer` or `limit`); a removal that includes sub-projects SHALL answer 200 with only them instead of 204. One change SHALL reach at most 200 sub-projects, in walk order, and report the rest as skipped with `limit`. A refused sub-project SHALL stay exactly as it was. The walk SHALL follow a sub-project only when its owner can see its parent, and the server SHALL refuse a project `parent_id` op that names a project its author cannot see. An invitation created by such an add SHALL record the sub-projects included when it is made, and on acceptance SHALL apply the change only to those still under the project, with the inviter's rights at that moment. Each role change on a sub-project SHALL be recorded in the audit log with that project's id. Sharing changes membership, never data, so it needs a connection, writes no operation, and every device of every affected person converges on its next sync, as with any membership change.

#### Scenario: Share a project and its sub-projects
- **WHEN** Alice owns "Home" with the sub-projects "x" and "y" (and "y / z" under y), and adds Bob as `editor` to Home with sub-projects included
- **THEN** Bob is an editor of Home, x, y and y / z, his devices receive all four on their next sync, under the same tree, and the answer lists x, y and y / z as changed

#### Scenario: Without the option
- **WHEN** Alice adds Bob to Home without `subprojects`
- **THEN** only Home is shared with Bob, as before

#### Scenario: Another member's private sub-project
- **WHEN** Carol, an editor of Home, has put her own unshared project "Carol's list" under Home, and Alice adds Bob to Home with sub-projects included
- **THEN** "Carol's list" stays private to Carol and the answer does not name it

#### Scenario: Not allowed on a sub-project
- **WHEN** Dan is an admin of Home but only a viewer of its sub-project "x", and adds Bob as `editor` to Home with sub-projects included
- **THEN** Bob is added to Home and to the other sub-projects, x is reported as skipped with `forbidden`, and Bob gets nothing on x

#### Scenario: Never lowers a role
- **WHEN** Bob is already an admin of "x" and Alice adds him to Home as `viewer` with sub-projects included
- **THEN** Bob stays an admin of x and becomes a viewer of Home and of its other sub-projects

#### Scenario: Remove from the tree
- **WHEN** Alice removes Bob from Home with sub-projects included, and Bob is also an editor of "y" through the group "Adults"
- **THEN** Bob's direct grants on Home, x, y and y / z are gone, he keeps y through Adults, and his devices purge Home, x and y / z on their next sync

#### Scenario: A sub-project added later
- **WHEN** after sharing Home and its sub-projects with Bob, Alice creates the sub-project "w" under Home
- **THEN** w is private to Alice until she shares it

#### Scenario: An invitation reaches the sub-projects listed when it was made
- **WHEN** Alice adds Bob, a stranger, to Home with sub-projects included, which makes an invitation, then creates the sub-project "w" under Home, then Bob accepts
- **THEN** Bob is a member of Home, x, y and y / z, and w stays private to Alice

#### Scenario: A project cannot be put under one its author cannot see
- **WHEN** Bob, an admin of Alice's project "x", sets x's parent to Alice's private project "Diary", or to a shared project he is not a member of
- **THEN** the op is refused with `forbidden`, x keeps its parent, and Alice sharing Diary with its sub-projects does not reach x

#### Scenario: More than 200 sub-projects
- **WHEN** Alice shares Home, which has 202 sub-projects, with its sub-projects included
- **THEN** the first 200 in walk order are shared, and the last two are reported as skipped with `limit` and stay as they were

#### Scenario: Anonymous or non-member request
- **WHEN** a request without credentials posts `subprojects: true` to the members route, and an authenticated non-member of Home does the same
- **THEN** the first gets 401 `unauthorized`, the second 404 `not_found`, and no project changes

#### Scenario: Editor tries to share the tree
- **WHEN** an editor of Home posts to its members route with `subprojects: true`
- **THEN** the response is 403 `forbidden` and no grant is written on Home or on any sub-project

### Requirement: Including sub-projects in the share dialog
When the project has sub-projects the actor may share, the share dialog SHALL offer "Include sub-projects (N)" beside adding a person or a group, on by default, with N counted from the device's local data by the rule above. When the project has such sub-projects, the Remove confirmation SHALL offer "Also remove from sub-projects (N)". After the change the dialog SHALL say how many sub-projects were reached, SHALL name them, and SHALL name any that were skipped. Without such sub-projects the dialog SHALL look as it does without this option. Both checkboxes SHALL be reachable with the keyboard, and like every sharing action they SHALL be disabled offline.

#### Scenario: Project without sub-projects
- **WHEN** the owner opens the share dialog of a project with no sub-projects
- **THEN** the dialog shows no sub-project checkbox

#### Scenario: Keyboard
- **WHEN** the owner of "Home", which has two sub-projects, tabs through the add row of the share dialog
- **THEN** focus reaches "Include sub-projects (2)", Space toggles it, and Enter on Add shares Home with or without x and y accordingly

### Requirement: A project shared with no one else
A shared project whose member list holds only one person, with no group and no open invitation, SHALL read as not shared: no shared mark in the sidebar and no members count in its header. It stays its own sharing scope, so sharing it again needs no move. This is read from the device's memberships, offline too.

#### Scenario: The last other member leaves
- **WHEN** the owner removes the only other member of "Garden"
- **THEN** the sidebar shows "Garden" without the shared mark and its header without "1 member"
