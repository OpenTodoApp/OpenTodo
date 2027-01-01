# Tasks

## 1. The shared rule

- [x] 1.1 Add the title rule (design D2) as a pure function in `internal/activity` and in `web/src/lib/activityTitles.ts` (a module of its own, so the first load does not grow), taking one event and its task's title ops sorted by (ts, device); verify with `go test ./internal/activity` and `cd web && npx vitest run src/lib/activity.test.ts`
- [x] 1.2 Add a top-level `titles` list of cases to `internal/activity/testdata/activity_fixture.json` (three renames, a comment between renames, a rename folded into a later event within `Window`, equal timestamps ordered by device, trimmed history with a known `from`, a losing op with no `from`, an empty title, no history), run it from `internal/activity/activity_test.go` and `web/src/lib/activity.test.ts`, and leave the existing expected events untouched; verify both suites pass and the existing cases still match `Derive` exactly
- [x] 1.3 Make sure `OPENTODO_UPDATE_FIXTURE=1 go test ./internal/activity` keeps the `titles` list, and update the "Activity events from ops" row in `docs/contracts.md`; verify by running the update command and `git diff` showing no change to `titles`, then `make docs-check`

## 2. Server

- [x] 2.1 In `internal/sync/activity.go`, add a method that reads the title ops of a set of task ids for a user, one batched query per readable scope with `readOps` and 400-id chunks, scoped like `ActivityOps` (`loadAccess`, `locate`) and keeping the token reach check `Get` applies, never querying ops by task id alone; verify with a `go test ./internal/sync` case where a task moved from a personal project into a shared one gives the member only the shared scope's titles
- [x] 2.2 Add `TaskTitleThen string \`json:"taskTitleThen,omitempty"\`` to `apiEvent` in `internal/httpapi/comments.go` and fill it in `labelEvents` from 2.1 and 1.1, leaving it empty when unknown and `taskTitle` unchanged; verify with `go test ./internal/httpapi` cases for all four routes (task, project, feed, workspace): three renames give three titles with `taskTitle` current, a comment and a time entry keep the title of their time, paging across pages, and a caller without access to an earlier scope gets no title from it
- [x] 2.3 Extend `internal/httpapi/feed_cost_test.go` so paging with titles still matches the whole history and first-page cost does not grow with history; verify `go test ./internal/httpapi -run Feed`
- [x] 2.4 Document `taskTitleThen` in `docs/api.md`, regenerate `docs/openapi.json` with `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`, and grow the v1 snapshot with `go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update`; verify `go test ./...` passes and the snapshot diff only adds the field

## 3. Web client

- [x] 3.1 Add `taskTitleThen?: string` to `ActivityEvent` in `web/src/lib/types.ts`, and decrypt it in `decryptActivityPage` (`web/src/lib/e2ee.ts`) like `taskTitle`, treating an undecryptable value as unknown; verify with a case in `web/src/lib/e2ee.test.ts`
- [x] 3.2 Add a helper in `web/src/lib/activityTitles.ts` that attaches `taskTitleThen` to events from `db.activity` title entries read through the `entityId` index, sorted by (ts, device), keeping a value the server sent and treating a stored `from` of `undefined` as unknown; call it from the four views (a `useTitlesThen` hook over the merged local and server list), not from `projectActivity` or `feedEvents`; verify with `web/src/lib/activity.test.ts` and an unchanged `web/src/lib/feed.test.ts` (unread counts)
- [x] 3.3 Put `e.taskTitleThen` first in the title of `FeedView.tsx`, `ProjectActivity.tsx`, `WorkspaceActivity.tsx` and `assistant/blocks/ActivityBlock.tsx` (data from `assistantBlockData.ts`), links still by id; verify with `web/src/app/feedView.test.tsx` and `web/src/app/workspaceActivity.test.tsx` (three renames show three titles, also offline; a server event without the field falls back) and new tests for project activity (`web/src/app/projectActivity.test.tsx`) and the assistant block
- [x] 3.4 Describe the behaviour in `docs/sync.md` (Activity), `docs/comments-and-activity.md` and `docs/workspace-activity.md`; verify `make docs-check`
- [x] 3.5 Run `cd web && npm test && npm run build` and `make bundle-budget`; verify all pass and no new strings appear in `make i18n-check`

## 4. Release files and final checks

- [x] 4.1 Add `changelog.d/Fixed/activity-title-then.md`, then `make docs`; verify `make repo-check` and `make docs-check`
- [x] 4.2 Run `make dev`, repeat the three-title example in a shared project, and check Updates online and offline; take before and after screenshots for the pull request
- [x] 4.3 Run `make check`; verify it passes, then archive the change with `/opsx:archive` and run `make openspec-validate` again
