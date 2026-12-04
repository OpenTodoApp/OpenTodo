> Waiting for the maintainer to choose between options A, B and C (design D1). These tasks are for option A.

## 1. Server

- [ ] 1.1 `subprojectsFor(actor, project)` walks `parent_id` over the projects the actor can see. It skips deleted projects, stops on cycles and never returns another member's private project (go test `internal/sync/subprojects_test.go`)
- [ ] 1.2 `AddMember`, `SetGroupGrant` (create), `RemoveMember` and the group grant delete take `subprojects`. Each runs in one transaction, shares an unshared sub-project first, never lowers a role, and skips with a reason where the actor may not grant. Cases: viewer of a sub-project, admin of the parent but not of a sub-project, another member's private sub-project left untouched (go test `internal/sync/subprojects_test.go`)
- [ ] 1.3 The routes take `subprojects` and answer with the sub-projects changed and skipped; 401 without credentials, 404 for a non-member, 403 for an editor (go test `internal/httpapi`)
- [ ] 1.4 Additive migration: `member_invitations.subprojects`. An invitation records it and applies it on acceptance with the inviter's rights at that moment (go test `internal/sync`)

## 2. Client

- [ ] 2.1 Share dialog: "Include sub-projects (N)" when N > 0, and a result that names the sub-projects reached and skipped. Remove offers "Also remove from sub-projects (N)" (vitest `src/app/ShareDialog.test.tsx`)
- [ ] 2.2 Shots at 1280 and 390 px in light and dark (`make shots`)

## 3. Docs and check

- [ ] 3.1 `docs/sharing.md` and `docs/api.md` describe the checkbox and the `subprojects` parameter. Changelog fragment `changelog.d/Added/share-sub-projects.md`. Run `make docs` and `make docs-check`
- [ ] 3.2 `make check` and `make openspec-validate`
