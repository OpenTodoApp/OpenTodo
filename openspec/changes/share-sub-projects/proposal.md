# Share sub-projects with their parent

> **Decision needed.** This change is a proposal only, with no code. Sharing a project tree changes who can see what. On #1903 the maintainer decided not to take on access that is worked out for a whole tree "for now". The design sets out three options. The specs and tasks describe the recommended one, option A, which needs no new access model. Pick A, B, C or none before `/opsx:apply`.

## Why

GitHub issue #2173 (v1.10.1): sharing "Home" with someone gives them Home but not its sub-projects "x" and "y". A second person on the issue expected the same and suggested choosing which sub-projects to share. #1903 (closed, declined for now) asked for an option that also covers sub-projects created later.

Today this is the specified behaviour, not a bug: `project-sharing` defines membership per project, and `docs/sharing.md` says projects stay private until you share them. On the server a project becomes shared by moving it into its own sync scope (`project_scopes`), and `project_members` is materialised per project from its grants (`internal/sync/grants.go`). Nothing walks `parent_id`. So the person sees Home, and sees a sub-project only after it has been shared on its own, one dialog at a time.

## What Changes (option A, recommended)

- **Share dialog, adding a person or a group** to a project that has sub-projects: a checkbox "Include sub-projects (N)", on by default. N counts the live sub-projects at any depth that the person sharing may share. The same grant is then written for the project and each of those sub-projects, in one request and one transaction.
- **Share dialog, Remove** on such a project: a checkbox "Also remove from sub-projects (N)". It removes that person's direct grant (or that group's grant) from each of those sub-projects in the same transaction.
- **API**: `POST /api/v1/projects/{id}/members`, `DELETE /api/v1/projects/{id}/members/{userId}`, `POST /api/v1/projects/{id}/grants` and `DELETE /api/v1/projects/{id}/grants/{groupId}` take an optional `subprojects` (a body field on the posts, a query parameter on the deletes). The answer lists the sub-projects that changed and the ones skipped, each with a reason. Without the parameter the routes behave as today.
- Each sub-project stays a separately shared project afterwards. It has its own member list and its own roles. A sub-project created or moved under the parent later stays private until someone shares it (see Out of scope).

There is no new op field and no op at all, because membership is never an op. There is no new environment variable. The only data change is one nullable column on `member_invitations`, stored on the server and never synced (design D4). Otherwise the change writes the existing `project_grants` rows through the existing add, grant and remove paths.

## Out of scope

- **Inherited access** (options B and C in the design): a sub-project's members following its parent's grants, including sub-projects added or moved in later. #1903 asked for this and it was declined for now. It needs authorization tied to `parent_id`, which ops change offline.
- Choosing individual sub-projects in the dialog (the idea in the issue's comment). Option A shares every sub-project the person may share; any of them can then be unshared one at a time. A picker can follow if people ask for it.
- Changing a role across the tree in one step.
- Labels on shared tasks (#2454), which is a separate issue.

ROADMAP.md: none (an improvement from issues #2173 and #1903).

## Capabilities

### Modified Capabilities

- `project-sharing`: adding or removing a person or a group can include the project's sub-projects.
