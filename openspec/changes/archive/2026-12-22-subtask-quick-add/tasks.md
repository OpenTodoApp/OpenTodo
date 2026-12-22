## 1. Subtasks

- [x] 1.1 `createSubtaskFromLine` reads the line with quick-add syntax, without projects, in the parent's project; both add fields use it. Verify: `cd web && npx vitest run src/app/task-detail/subtasks.test.tsx` "a typed subtask reads quick-add syntax".

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Changed/subtask-quick-add.md`, subtasks guide. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `cd web && npm test`.
