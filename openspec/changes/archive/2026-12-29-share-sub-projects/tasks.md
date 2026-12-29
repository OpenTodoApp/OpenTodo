> The maintainer chose option A (design D1).

## 1. Server

- [x] 1.1 `subprojectsOf(actor, project)` walks `parent_id` over the projects the actor can see. It skips deleted projects, stops on cycles and never returns another member's private project (go test `internal/sync/subprojects_test.go`)
- [x] 1.2 `AddMember`, `SetGroupGrant` (create), `RemoveMember` and the group grant delete take `subprojects`. Each runs in one transaction, shares an unshared sub-project first, never lowers a role, and skips with a reason where the actor may not grant. Cases: viewer of a sub-project, admin of the parent but not of a sub-project, another member's private sub-project left untouched (go test `internal/sync/subprojects_test.go`)
- [x] 1.3 The routes take `subprojects` and answer with the sub-projects changed and skipped; 401 without credentials, 404 for a non-member, 403 for an editor (go test `internal/httpapi`)
- [x] 1.4 Additive migration: `member_invitations.subproject_ids`. An invitation records the sub-projects included when it is made and, on acceptance, changes only those still in the tree, with the inviter's rights at that moment (go test `internal/store`, `internal/auth`, `TestSubprojectInvitationListsTheTreeWhenMade`)
- [x] 1.5 A project `parent_id` op naming a project its author cannot see is refused, and the walk follows an edge only when the sub-project's owner can see the parent (D9; `TestSubprojectsParentMustBeVisibleToTheAuthor`, `TestSubprojectsIgnoreGraftedEdges`)
- [x] 1.6 At most 200 sub-projects per change, the rest skipped with `limit` (D10; `TestSubprojectsLimit`)
- [x] 1.7 `role.changed` names the project (`TestSubprojectRoleChangesNameTheProject`); the OpenAPI description declares the `subprojects` query parameter and the removals' 200 `{subprojects}` and 204 answers

## 2. Client

- [x] 2.1 Share dialog: "Include sub-projects (N)" when N > 0, and a result that names the sub-projects reached and skipped. Remove offers "Also remove from sub-projects (N)" (vitest `src/app/ShareDialog.test.tsx`)
- [ ] 2.2 Shots at 1280 and 390 px in light and dark (`make shots`) Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 3. Docs and check

- [x] 3.1 `docs/sharing.md` and `docs/api.md` describe the checkbox and the `subprojects` parameter. Changelog fragment `changelog.d/Added/share-sub-projects.md`. Run `make docs` and `make docs-check`
- [x] 3.2 `make check` and `make openspec-validate`
