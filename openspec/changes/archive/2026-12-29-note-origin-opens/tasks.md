## 1. Origin part opens the note

- [x] 1.1 The origin part of a `note` origin is a control and opens the note through `openNoteOrigin` in the task panel and the phone's task page. Verify: `npx vitest run src/app/task-detail/facets.test.tsx -t "note origin"`.
- [x] 1.2 Changelog fragment `changelog.d/Fixed/note-origin-opens.md`. Verify: file present.
- [x] 1.3 Before/after shots at 1280 and 390 px, light and dark, attached to the pull request; `make check` green in CI.
