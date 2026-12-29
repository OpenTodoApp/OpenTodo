# Design: share-sub-projects

## Context

- `share()` (`internal/sync/members.go`) shares a project. It moves the project's ops, and those of its tasks, sections, fields, notes, rules, comments, attachments and time entries, from the owner's personal scope into `project:<id>`. `project_scopes` records the owner. Every later grant goes through `project_grants`, and `recomputeProject` rewrites `project_members`. That handles the history replay for someone who joins, and the unassignment and purge for someone who leaves.
- The server checks every op against the author's role in the op's scope when it receives it (`resolve` in `internal/sync/scope.go`). A project's `parent_id` is an ordinary field. The owner of an unshared project may write it, and so may the owner or an admin of a shared one, offline too. Sync never rejects it for tree reasons.
- So a sub-project of a shared project is one of two things. It can be private to its owner, who is the owner of the parent or a member who put their own project under it. Or it can be shared on its own, with any members and roles. A member who cannot see a sub-project never learns that it exists.
- Two settings already follow the tree. Custom fields apply to sub-projects (`custom-fields`), and "Keep away from AI assistants" is inherited from the nearest ancestor (`agent-project-exclusion`). Both only change what is read. Neither decides who may read or write data.

## D1. Options

**A. Share the sub-projects too, once (recommended).** Adding a person or a group to a project can also write the same grant on each sub-project the actor may share. Removing can do the same in reverse. Access stays per project, as specified today; the dialog only saves N repetitions. This covers the reported case and the idea in the issue's comment. It does not cover a sub-project created later, which stays private until shared, as today.

**B. Inherited access, always.** A project's effective members are those of its own grants plus those of every ancestor's grants, the highest role winning (the rule groups already use). A sub-project created or moved under a shared parent is shared with the parent's members at once. A sub-project moved out loses them. This matches what most people expect from folders. It costs the following:
- `parent_id` becomes an access decision. When the server applies a `parent_id` op, which may have been written offline days earlier, it would share a personal project by moving it into its own scope, or take members away. Today no op changes who can see anything (the "Task scope is fixed by its project" requirement). B breaks that rule for projects.
- `parent_id` needs new authorization. Moving a project into a shared tree shows its data to that tree's members, and moving it out takes them away. Take an admin of a sub-project who is only a viewer of the parent. They could cut the parent's members off by moving the sub-project out. So a move would need grant rights on both sides, and the server would reject such ops after the fact.
- Ownership gets mixed. A viewer of "Home" who puts their own project under Home makes Home's owner an admin of that project.
- A sub-project can never be more restricted than its parent. Sharing Home without "Home / Gifts" means moving Gifts out first.
- Every grant, group change, move and delete has to recompute the subtree. It needs convergence tests with offline moves.

**C. Inherited access, per grant (#1903).** As B, but only grants marked "include sub-projects" flow down, and the member list says "through Home". It has the costs of B, plus a flag on grants and a second source of access for the dialog to show.

A fixes the complaint with no new access rule and no op that changes who can see what. It can ship without revisiting the #1903 decision, and it does not rule out C later. A grant that A writes is an ordinary direct grant, which C could later mark as inherited.

## D2. Which sub-projects (option A)

The server picks them, not the client, inside the same transaction as the parent's grant:

1. Walk `parent_id` down from the project over the projects the actor can see: those in the actor's personal scope and the shared projects they are a member of. The tree is read before the project's own change, so removing someone does not hide the sub-projects they filed under it. An edge is followed only when the sub-project's owner can see the parent (D9). A visited set bounds the walk if synced data holds a cycle. Deleted projects and their subtrees are skipped. Archived ones are included, because they still belong to the project. The walk reaches at most 200 sub-projects (D10).
2. Keep a sub-project only if the actor may grant the role there (`CanGrant` with the actor's role in that sub-project). It is always in the project's workspace, because a sub-project follows its root's workspace. For an unshared sub-project the actor must be its owner. The server first shares it with `share()`, exactly as the dialog does today.
3. A sub-project that another member keeps private is invisible to the actor, so it is never touched, listed or counted. A sub-project where the actor may not grant the role is skipped and reported as `forbidden`. So is one where the grant would fail on its own, with that grant's reason (`not_in_workspace`, `project_id_conflict`). One where the person already holds an equal or higher direct grant is reported as `already_member`. An account with end-to-end encryption cannot share a project that is not shared yet (e2ee D8), so its unshared sub-projects are skipped as `encrypted`. Leaving a tree skips the sub-projects the actor owns as `owner_must_transfer`. A sub-project where the change has nothing to do (a removal for someone who has no direct grant there) is in neither list.
4. Each sub-project runs in a savepoint of the one transaction. A refusal rolls back that sub-project alone, so a skipped one stays exactly as it was (an unshared one stays unshared); any other error aborts the whole change. The project's own change runs first, with today's rules and errors.

Nothing reaches beyond the subtree. Each grant is the call the dialog already makes for that project, authorized on that project.

## D3. Roles in nested shares

A grant written with `subprojects` never lowers anyone's role. Where the person already has a direct grant on a sub-project at the same or a higher role, it stays as it is. Their effective role stays the highest of their direct and group grants, as today. Changing a role later is done per project.

Removing with `subprojects` removes the person's direct grant (or the group's grant) from each sub-project where the actor may remove it, whatever role it carries. It never removes the owner. Access that comes from a group grant on a sub-project stays, and the member list shows it as coming from that group. The owner and admins of a sub-project can still add the person back there.

## D4. Invitations

Adding a stranger can become an invitation (`project-sharing` "Membership invitations for strangers"). In that case the invitation records the ids of the sub-projects the walk found when it was made, not a switch. On acceptance the walk runs again as the inviter, and the change reaches only the recorded sub-projects that are still under the project, with the inviter's rights at that moment, so a right lost in between is not used. A sub-project added after the invitation stays private, as when sharing directly. Asking again replaces the list. Invite links stay single-project (out of scope).

## D5. Client

The Share dialog (`web/src/app/ShareDialog.tsx`) counts the sub-projects from local data by the same rules, because the device holds exactly what the actor can see. It shows the checkbox only when the count is above zero, so a project without sub-projects looks as it does today. After the request it shows the server's answer, "Shared with Home and 2 sub-projects", names the sub-projects it reached, and names any sub-project that was skipped. Sharing needs a connection, as today, and the add stays disabled offline.

Remove asks for confirmation only when the person is on sub-projects the actor may remove them from; otherwise it removes at once, as today. In a created workspace's directory the one checkbox under the person picker also applies to granting a group and to setting a group back to "Not shared"; changing a group's role stays per project.

Interface budget: one checkbox in the add row and one in the remove confirmation. There is no new chrome above a list and no new shortcut.

## D9. Who may draw an edge

`parent_id` is an ordinary field, so a project's admin could hang it under a project they cannot see, for example the owner's private "Home". The owner sharing Home with its sub-projects would then share that project too, without having put it there. Two rules close this:

1. The server refuses (`forbidden`) a project `parent_id` op that names a project its author cannot see: a shared project they are not a member of, or a project stored only in another account's personal scope. An id stored nowhere (a parent created in the same batch, or one deleted for good) and the value already stored are accepted, so offline clients and replays keep working.
2. The walk follows an edge only when the sub-project's owner (the actor, for a project that is not shared yet) can see the parent. This covers edges written before rule 1, and edges whose author has lost access since.

Each sub-project the walk keeps is still authorized on its own (D2).

## D10. Size

One change reaches at most 200 sub-projects, in walk order (by depth, then id), in one transaction. The rest are reported as skipped with the reason `limit` and left as they are; the actor can share them from a deeper project. An invitation records at most the same 200.

## Audit

Each role change the tree change makes is recorded as `role.changed` with `shared_project_id`, so the log says which project of the tree it was.

## Data model

`project_grants` and `project_members` rows are written as today. `member_invitations` gains a nullable `subproject_ids` column (a JSON array of project ids) in an additive migration. It is stored on the server, never synced and never an op. The op schema does not change. There is no dependency, and no effect on image size or memory.

## Risks

- Someone who misses the checkbox can share more than they meant to. It is on by default because both people on the issue expected that, and the result names every sub-project it reached.
- A bulk share moves several projects into their own scopes in one transaction. The existing grants benchmark (`grants_bench_test.go`) gets a case with a three-level tree of 50 projects.
