# Tasks

- [x] 1.1 The project's notes as end cards of the `list` view (D1). Verify: `npx vitest run src/app/surfaces/projectNotes.test.ts src/app/surfaces`.
- [x] 1.2 `/notes?project=<id>` as the Notes page's chip (D2). Verify: `npx vitest run src/app/surfaces/projectNotes.test.ts`.
- [x] 1.3 Guide line and changelog. Verify: `make docs-check`.
- [x] 1.4 Android: `ListModelTest.aProjectsNotesComeAfterItsTasks` (JVM) and `ListsUiTest.aProjectsNotesShowAfterItsTasksAndOpenTheNote` on the CI emulator, over the fixture `list-project-notes.json`; CI green. iOS draws the same plain card (`CardRow`), checked on TestFlight. Done 2026-12-29: both Android tests green on the v1.33.0 tag's CI (run 52529480506, "Instrumented tests (emulator)").
