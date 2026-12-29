# Tasks

## 1. Rule

- [x] 1.1 `web/src/lib/heldBack.ts` and `internal/inbox/held.go` hold back on any plan of a task above, pinned by `heldBack.vectors.json` (`heldBack.test.ts`, `TestHeldBackVectors`)

## 2. Web

- [x] 2.1 Anytime in `tasksForView` and `patchViewTasks` (`listGroups.test.ts`)
- [x] 2.2 On-device assistant `list_tasks` view `anytime` reads the parent's due and deadline (`npm test`)

## 3. Server

- [x] 3.1 Agent tools `list_tasks` view `anytime` (`TestAnytimeFollowsParent`)
- [x] 3.2 `ot list --anytime` (`TestPlanningListOutput`)

## 4. Docs and checks

- [x] 4.1 Built-in views, deadlines and start dates, time sectors and CLI guides, changelog fragment
- [x] 4.2 `make check`
