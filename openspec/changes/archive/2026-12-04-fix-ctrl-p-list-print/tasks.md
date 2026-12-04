## 1. Browser print

- [x] 1.1 Reproduce a missing Today row in an A4 print, then add a failing test for a paper-width media-query change while print media is active.
- [x] 1.2 Keep screen media-query results during printing and verify they update normally after print preview closes with the media-query regression test, the task panel resize test and `web/src/app/printList.test.tsx`.
- [x] 1.3 Compare the Today and Upcoming titles, groups, rows and page counts in Edge A4 and Letter PDFs before and after the fix. Verify native Ctrl+P opens the populated Today preview on Windows.

## 2. Docs and checks

- [x] 2.1 Update the print guide and add the Fixed changelog fragment. Run `make docs` and `make docs-check`.
- [x] 2.2 Run `npm test` and `npm run build` in `web/`, `make check` and `make openspec-validate`. Archive the completed change.
