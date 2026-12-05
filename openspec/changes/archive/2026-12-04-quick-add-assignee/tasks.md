# Tasks

## 1. Parser

- [x] 1.1 `&name` token with `Context.ProjectID` and `Context.Members` in `internal/quickadd` (`assignee.go`, `parse.go`, mark `assignee`) and `projectId`/`members` in `web/src/lib/nlp` (`attributes.ts`, `parse.ts`, chip `assignee`, `unmatched` with `of: 'member'`): verified by `go test ./internal/quickadd` and `npm test` in web/ (`assignee.test.ts`, `nlp.test.ts`)
- [x] 1.2 Shared vectors in their own block (field's project, line's project in either order, line beats field, another project's member, personal project, no project, prefix, ambiguous prefix, exact before prefix, email name, dashed whole name, case and accents, `&` in prose, trailing comma, first match only, quotes, with other tokens): verified by `TestSharedVectors`, `TestQuickAddParseSharedVectors` and `vectors.test.ts`

## 2. The app

- [x] 2.1 Quick add builds the members from the cached memberships of its own projects and takes the field's project (list, section row, phone sheet, command bar); `toTaskInput` hands `assignee_id` to the task: verified by `quickAddAssignee.test.tsx` and `assignee.test.ts`
- [x] 2.2 `&` suggestions with a token that names exactly the member, the assignee chip, the miss chip and the command bar's Assignee row: verified by `quickAddAssignee.test.tsx` and `assignee.test.ts`
- [x] 2.3 Two new strings in every shipped catalog: verified by `make i18n-check`

## 3. The command line, docs and archive

- [x] 3.1 `ot add --natural` reads the members of the line's `#project` or `--project` when shared and sends `assignee_id`: verified by `TestAddNaturalAssignee`
- [x] 3.2 `docs/quick-add.md` (the token, suggestions, the command bar row, where it is not read): verified by `make docs-check`
- [x] 3.3 Changelog fragment, roadmap row and archive: verified by `openspec validate --all --strict`
