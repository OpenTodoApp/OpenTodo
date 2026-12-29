## 1. Contract and web

- [x] 1.1 `task-sheet` view, `ShellTaskSheet`, `ShellTaskRef`, `selected`, `title`; `make bridge-contract` — `make repo-check`
- [x] 1.2 `taskSheetView` builds the sheet from a task — `npx vitest run src/app/surfaces/taskSheetView.test.ts`
- [x] 1.3 The channel host serves the view and follows the task; `rename` applies the title with Undo — `npx vitest run src/lib/intents`
- [x] 1.4 Bridge fixture `task-sheet.json` — `npx vitest run src/lib/shellBridge.fixture.test.ts`

## 2. iOS

- [x] 2.1 `TaskSheetSurface` follows the view and sends the intents; falls back to the route — `TaskSheetTests`
- [x] 2.2 The sheet (title, When picks, Choose…, Project, Priority menu, Open details) from a row tap and a left swipe on a phone — CI iOS build and tests
- [ ] 2.3 Screenshots light and dark on the pull request

## 3. Records

- [x] 3.1 Decision in `docs/design-decisions.md`, changelog fragment `changelog.d/Added/native-task-sheet.md`
- [ ] 3.2 Android follow-up issue (named in the pull request; opened once the maintainer agrees)
