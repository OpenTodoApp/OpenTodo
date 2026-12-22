# Tasks

## 1. Display options and storage

- [x] 1.1 `web/src/lib/listDisplay.ts`: add `anytime`, `someday` and `assigned` built-in kinds with only Nest subtasks (`onlyNest`), per-field reads and writes, and Reset; `useListDisplay.tsx` / `useListModel.ts` wire the display button and hide parts a view does not offer; `DisplayOptionsBody.tsx` leaves out Order by and More options when no order is offered and focuses Reset on the switch. Verify: `cd web && npx vitest run src/lib/listDisplay.test.ts src/app/nestSubtasksMoreViews.test.tsx`.
- [x] 1.2 `internal/sync/ops.go`: add `anytime_subtasks`, `someday_subtasks` and `assigned_subtasks`; regenerate `web/src/generated/opSchema.ts`, `internal/sync/testdata/schema_fixture.json` and `internal/httpapi/testdata/v1_surface.json`. Verify: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` and `go test ./internal/sync ./internal/httpapi`.

## 2. List grouping and native tree

- [x] 2.1 `web/src/lib/listGroups.ts`: nest each project group's tree when `display.subtasks` is on, keeping the view's top-level order, manual child order and breadcrumb for a parent not listed. Verify: `cd web && npx vitest run src/lib/listGroups.test.ts src/app/nestSubtasksMoreViews.test.tsx`.
- [x] 2.2 `web/src/app/surfaces/useTodayView.ts` and `useListView.ts`: pass `folds` for nested Today and Upcoming rows so native shells draw the fold. Verify: `cd web && npx vitest run src/app/surfaces/todayView.test.tsx src/app/surfaces/listView.test.tsx`.

## 3. Docs and OpenSpec

- [x] 3.1 Update `docs/arrange-built-in-views.md`, `docs/group-and-order.md`, `docs/built-in-views.md` and `docs/row-layouts.md`; add `changelog.d/Added/nest-subtasks-more-views.md`. Verify: `cd web && npm run docs:check`.

## 4. Checks

- [x] 4.1 Run targeted vitest tests, `cd web && npm run typecheck`, targeted eslint, `cd web && npm run docs:check`, `node scripts/i18n-check.mjs` and `make openspec-validate`. Verified by their exit codes.
- [ ] 4.2 Full `make check` and CI (Go tests, web tests, lint, build, iOS/Android where touched) pass in the pull request. Verify by the PR checks.
