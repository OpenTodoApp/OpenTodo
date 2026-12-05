# Tasks

Apply only after the maintainer has chosen an option in design.md and answered Q1–Q5; update the specs first if the choice differs from option A.

## 1. Parser

- [ ] 1.1 `%name` token in `web/src/lib/nlp` (`attributes.ts` `matchWorkspace`/`workspaceMiss`, `parse.ts`: `ParseContext.workspaces`, `currentWorkspaces`, `ProjectRef.workspace`, chip `workspace`, `ParseResult.workspace`, `#` deferred and narrowed to the target, `unmatched` with `of: 'workspace'`): verified by `npm test` in web/ (`nlp.test.ts`, a new `workspaceToken.test.ts`)
- [ ] 1.2 The same in `internal/quickadd` (`attributes.go`, `parse.go`, `Context.Workspaces`, `Project.Workspace`): verified by `go test ./internal/quickadd`, including `fuzz_test.go`
- [ ] 1.3 A vectors block in `web/src/lib/nlp/quickadd.vectors.json` covering every scenario of the natural-language-capture delta (D3 table, prefix, ambiguity, duplicate names, one workspace, `50%`, `%20`, quotes, link, first match, both orders, dismissal): verified by `TestSharedVectors`, `TestQuickAddParseSharedVectors` and `vectors.test.ts`

## 2. The app

- [ ] 2.1 Quick add passes every workspace's projects with their workspace, the workspace list and the current set (list, section row, phone sheet, command bar, multi-line paste); title edits and subtask lines pass no workspaces: verified by a new `quickAddWorkspace.test.tsx`
- [ ] 2.2 Task creation takes the target workspace: `workspace_id` for a project-less task and for new labels in the creating batch, labels looked up in the target workspace, a polite status naming the workspace: verified by `quickAddWorkspace.test.tsx` and `ops.test.ts`
- [ ] 2.3 `%` suggestions, `#` suggestions narrowed after `%`, the chip, the miss chips and the command bar's Workspace row: verified by `suggest.test.ts`, `quickAddWorkspace.test.tsx` and `npm run build` in web/
- [ ] 2.4 New strings in every shipped catalog: verified by `make i18n-check`
- [ ] 2.5 Shots of the chip and the `%` list at 1280 and 390 px, light and dark: verified by `make shots`

## 3. Server, docs and archive

- [ ] 3.1 `POST /api/v1/quick-add/parse` passes workspaces and each project's workspace and answers `fields.workspace_id` and `unmatched_workspaces`: verified by `go test ./internal/httpapi -run QuickAdd`
- [ ] 3.2 `docs/quick-add.md` (token row, suggestions, conflict with `#`, where it is not read), the cheat sheet's quick-add syntax row, `docs/workspaces.md`: verified by `make docs-check`
- [ ] 3.3 Changelog fragment `changelog.d/Added/quick-add-workspace-token.md`, roadmap row, archive: verified by `openspec validate --all --strict` and `make check`
