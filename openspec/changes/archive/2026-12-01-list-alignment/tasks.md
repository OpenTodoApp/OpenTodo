# Tasks

## 1. Row geometry

- [x] 1.1 The leading slot takes no width on a fine pointer and keeps `--row-lead` on a coarse one; the fold arrow hangs before the circle; `rowIndent` steps 1.75 rem; the add line, the subtask line, the expanded details, the drop line, the drag step, the sub-project rows and the skeleton follow. Verified: `web/src/app/taskRow.test.tsx`, `web/src/app/task-list/*.test.tsx` (`npx vitest run src/app`).
- [x] 1.2 Rows that hang a fold arrow stay drawn when skipped off screen (clip margin). Verified: screenshots at 1280 px (project with subtasks).

## 2. Group headers

- [x] 2.1 The chevron over the circles and the label at the titles in a bar; the count pill everywhere; `countTone` removed. Verified: `web/src/ui/patterns/ListGroupHeader` stories, `npx vitest run src/ui`.
- [x] 2.2 12 px under every group's last row. Verified: screenshots of Upcoming and a project.

## 3. Facts

- [x] 3.1 12 px between the title and the column; the column's slot gap off the Detailed line; the Inbox's source line always under the title. Verified: `web/src/app/rowGrid.test.tsx`, screenshots of Today (One line and Detailed) and the Inbox.
- [x] 3.2 `unusedSlots` has an `origin` slot and a row leaves out its trailing group when it is unused and the row has no score. Verified: `web/src/app/rowGrid.test.tsx`.

## 4. Checks, docs, release

- [x] 4.1 Visual baselines regenerated (UI baselines workflow). Verified: CI "UI check".
- [x] 4.2 `npm run typecheck`, `npm run lint`, `make i18n-check`, `make openspec-validate`, `make docs-check`, `make repo-check`.
- [x] 4.3 Changelog fragment `changelog.d/Changed/list-alignment.md`.
