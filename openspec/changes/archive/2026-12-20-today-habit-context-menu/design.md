## Decisions

Reuse the board's action builder and shared ActionMenu, loaded on demand from Today. Use the task-row pointer placement and standard row keyboard menu pattern. The card remains visually identical until the menu opens; a dedicated visible trigger would take card space. No new screen, pattern or layout is introduced.

The menu uses the existing habit undo functions and form, with no data model, API, dependency, image size or server memory impact. Today gains no chrome, visible task properties, sidebar destinations or scroll regions. Existing row menu shortcuts are reused.
