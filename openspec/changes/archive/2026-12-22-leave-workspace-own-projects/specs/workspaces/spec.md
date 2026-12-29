## MODIFIED Requirements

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
