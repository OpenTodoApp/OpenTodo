# Tasks

- [x] 1.1 The project's notes as end cards of the `list` view (D1). Verify: `npx vitest run src/app/surfaces/projectNotes.test.ts src/app/surfaces`.
- [x] 1.2 `/notes?project=<id>` as the Notes page's chip (D2). Verify: `npx vitest run src/app/surfaces/projectNotes.test.ts`.
- [x] 1.3 Guide line and changelog. Verify: `make docs-check`.
- [x] 1.4 Android: `ListModelTest.aProjectsNotesComeAfterItsTasks` (JVM) and `ListsUiTest.aProjectsNotesShowAfterItsTasksAndOpenTheNote` on the CI emulator, over the fixture `list-project-notes.json`; CI green. Done 2026-12-29: both green on the v1.33.0 tag's CI (run 52529480506, "Instrumented tests (emulator)").
- [ ] 1.5 @person On an iPhone with the TestFlight build, a project's notes show after its tasks.
  - Open a project that has notes, with Native screens on.
  - Scroll to the end of its tasks and tap a note.
  Expect: the project's notes are listed after its tasks, and a tap opens the note.
