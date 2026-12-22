## 1. Data

- [x] 1.1 `project_prefs.nonempty_groups_first` in `internal/sync/ops.go`; regenerate `web/src/generated/opSchema.ts`, `internal/sync/testdata/schema_fixture.json` and the v1 surface

## 2. Groups and panel

- [x] 2.1 Read, write and reset the option in `web/src/lib/listDisplay.ts`; board value in `useListDisplay.tsx` and `useListModel.ts`
- [x] 2.2 `nonemptyBucketsFirst` and `boardColumns` ordering in `web/src/lib/listGroups.ts`; list loop keeps Later by section and Archived sections at the end
- [x] 2.3 Display options' **Group order** select in `DisplayOptionsBody.tsx`, shown for a project list grouped by section and a board whose columns are sections
- [x] 2.4 Tests `web/src/lib/listDisplay.test.ts` and `web/src/app/nonemptyGroupsFirst.test.tsx`

## 3. Docs and checks

- [x] 3.1 `docs/group-and-order.md`, `docs/sections-and-boards.md`, `docs/sync.md`; changelog fragment and OpenSpec delta
- [x] 3.2 `vitest`, `tsc --noEmit`, `make i18n-check`, `make openspec-validate`, `go test ./internal/sync ./internal/httpapi`

## Final verification

- [ ] Run the full upstream checks after review and resolve any findings.
