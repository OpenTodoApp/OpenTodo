## 1. Board

- [x] 1.1 `orderColumns` in `web/src/lib/listGroups.ts` sorts each non-Completed column by the display's comparator; `useListModel` applies it to the board's columns (vitest `src/app/boardOrderBy.test.tsx`: by due date, descending, manual again; `orderColumns` leaves Completed and manual order alone)
- [x] 1.2 `useListDisplay` shows the panel on a project board with Order by and the direction only, and enables the `r` order keys there (vitest `src/app/boardOrderBy.test.tsx`: no Group by, no Show on rows, choosing Due date reorders the cards)

## 2. Check

- [x] 2.1 vitest of the board, display and list tests, `npm run build`, `make bundle-budget`, `make openspec-validate`, `make docs-check`
