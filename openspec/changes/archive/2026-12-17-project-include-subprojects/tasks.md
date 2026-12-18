# Tasks: project-include-subprojects

## 1. Data

- [x] 1.1 Add `sub_projects` (`kBool`, default `false`) to `project_prefs` in `internal/sync/ops.go` `Schema` and regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; document it in `docs/sync.md`

## 2. Web

- [x] 2.1 Read and write `subProjects` in `web/src/lib/listDisplay.ts` for projects; verify `listDisplay.test.ts` and `includeSubProjects.test.tsx`
- [x] 2.2 Offer the switch in the display panel on a project's List with sub-projects only; verify `includeSubProjects.test.tsx`
- [x] 2.3 Include the subtree's open tasks in the project scope (`tasksForView`, `patchViewTasks`), show the project on their rows, offer no arrow on the sub-project rows; verify `includeSubProjects.test.tsx`, `subProjects.test.tsx` and `incrementalEquivalence.test.ts`
- [x] 2.4 Keep a sub-project's task out of the rows' drop places (`useListDrag.ts`); verify the drag tests in `web/src/app/task-list`

## 3. Docs

- [x] 3.1 Describe the option in `docs/projects.md`; add `changelog.d/Added/project-include-subprojects.md`; run `make docs` and `make docs-check`
