# Tasks

## 1. Design

- [x] 1.1 Prototype canvas with variants A, B, C at 1280 and 390, Luce and Notte; the maintainer chooses. Verify: canvas link in the issue thread.

## 2. Data

- [x] 2.1 `task.waiting_on` (content) and `task.waiting_since` in `Schema`, regenerate the op schema. Verify: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/sync/... ./internal/e2ee/...`.
- [x] 2.2 `waitingOn`, `waitingDays`, `outsideNames` in `web/src/lib/people.ts`; the undo actions that set and clear the wait. Verify: `people.test.ts`, `npm test`.

## 3. Client

- [x] 3.1 The assignee picker's "Not in the app" group and create option; the personal Add menu entry. Verify: `task-detail/waitingOn.test.tsx`.
- [x] 3.2 Rows (desktop chip, phone and native fact) and the panel's Who line. Verify: `phone/rowModel.test.tsx`, `npm run build`.
- [x] 3.3 Waiting groups by name; not a next action. Verify: `method/rules.test.ts`.
- [x] 3.4 Docs, changelog fragment, translations, `make docs`. Verify: `make docs-check`, `make i18n-check`.
- [x] 3.5 Before and after shots at 1280 and 390, light and dark, in the pull request; then archive the change. Verify: the shots attached, `make repo-check`.
