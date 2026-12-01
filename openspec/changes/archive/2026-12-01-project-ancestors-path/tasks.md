## 1. Specs

- [x] 1.1 Delta for `project-organization` (ADDED "The path above a sub-project") and `app-shell` (MODIFIED "A page header follows its own width"). Verified by `make openspec-validate`.

## 2. Header

- [x] 2.1 `TaskPath` takes `label` and `heading`: a page title as its last step, kept beside the back step. Verified by `npx vitest run src/app/task-detail/taskPathBack.test.tsx` (the task page unchanged).
- [x] 2.2 `ProjectHeader` shows a sub-project's ancestors through `TaskPath`, the nearest only as a back step in a narrow header; a top-level project unchanged. Verified by `npx vitest run src/app/projectPath.test.tsx src/app/projectHeader.test.tsx` (three and four levels, keyboard, right to left, narrow, a move from another device, an archived parent, a cycle) and `npx vitest run src/lib/tree.test.ts` (`projectAncestors`).
- [x] 2.3 "Project path" in every catalog. Verified by `make i18n-check`.

## 3. Stories and docs

- [x] 3.1 Story `ProjectThirdLevel` in `web/src/app/taskList.stories.tsx`; baselines from the UI baselines workflow for it and for `ProjectWithSubProjects` and `ProjectWithSubProjectsOpen` (run 46546423482: four new PNGs for the new story; the other two show the top-level Work and are unchanged). Verified by the workflow run and `make ui-lint`.
- [x] 3.2 `docs/projects.md` (Sub-projects) names the path. Verified by `make docs` and `make docs-check`.
- [x] 3.3 Changelog fragment `changelog.d/Added/project-ancestors-path.md`. Verified by `make repo-check`.

## 4. Check

- [x] 4.1 In `web/`: `npm run lint`, `npm run typecheck`, the touched suites, `npm run build`; then `make bundle-budget`, `make ui-lint`, `make openspec-validate`.

## Follows later

The phone UI (`web/src/phone`) below 768 px: its bar keeps the sub-project's name alone until a follow-up change gives it the nearest project up.
