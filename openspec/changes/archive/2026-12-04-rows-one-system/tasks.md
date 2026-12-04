# Tasks

## 1. Rows

- [x] 1.1 Inbox rows without the source line; the origin item at the row's end; `lib/taskSource.ts` and its strings removed; verified by `npx vitest run src/app/inboxSplit.test.tsx src/app/taskRow.test.tsx`
- [x] 1.2 The time cell only on a row with a value, add lines without it; verified by `npx vitest run src/app/addBelow.test.tsx src/app/rowGrid.test.tsx` and the inbox, today and project shots
- [x] 1.3 Project groups in Anytime, Assigned, Someday and a label's view imply the project; verified by `npx vitest run src/lib/listGroups.test.ts` and the anytime shot

## 2. Group bars

- [x] 2.1 No project tint on group headers, lists and boards; verified by `npx vitest run src/app/projectGroupIcon.test.tsx` and the anytime and saved-view shots at 1280 and 390
- [x] 2.2 Completed's groups use the count pill and its search is a header button; verified by `npx vitest run src/app/logbook.test.tsx src/app/completedReview.test.tsx` and the completed shots

## 3. Other screens

- [x] 3.1 Trash rows as list rows with a row menu, Empty Trash in More actions; verified by `npx vitest run src/app/trashNotes.test.tsx src/app/useListKeysTrash.test.tsx src/app/bulk/trashConfirm.test.tsx` and the trash shots
- [x] 3.2 The Week's heads without the load line, tall blocks with more title, slot names before counts; verified by `npx vitest run src/app/calendarView.test.tsx src/app/slots.test.tsx` and the week shots
- [x] 3.3 The Plan's title without the range; verified by `npx vitest run src/app/planView.test.tsx` and the plan 390 shot

## 4. Docs and checks

- [x] 4.1 `docs/interface-guide.md` and the user docs updated; verified by `make docs && make docs-check`
- [x] 4.2 Changelog fragment `changelog.d/Changed/rows-one-system.md`; verified by `make repo-check`
- [x] 4.3 `npm test` and `npm run build` in web/, `make ui-lint`, `make i18n-check`, `make openspec-validate`
