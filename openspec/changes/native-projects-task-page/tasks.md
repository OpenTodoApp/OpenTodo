## 1. Contract and web

- [x] 1.1 Contract version 6: `task-page` view, `project` intent, Projects fields on `ShellListView`, `projects-native`; `make bridge-contract` — `make repo-check`
- [x] 1.2 `projectsView` and `taskPageView` from the web cards and the quick sheet — `npx vitest run src/app/surfaces`
- [x] 1.3 The channel host serves `/projects` as a native list and the `task-page` view; `project` intent and the `notes`, `add-subtask`, `page` task actions — `npx vitest run src/app/surfaces src/lib/intents`
- [x] 1.4 Bridge fixtures `list-projects.json`, `task-page.json`, `task-page-read-only.json` — `npx vitest run src/lib/shellBridge.fixture.test.ts`

## 2. iOS

- [x] 2.1 The shell lists `projects-native`; `ListScreen` draws the project cards, places, New project and the menu, and sends the `project` intent — `ListScreenTests` on `list-projects.json`
- [x] 2.2 `TaskPageSurface` follows the view and sends the intents; Open details opens it, falls back to the route — `TaskSheetTests` on `task-page.json`
- [ ] 2.3 Build and tests on a Mac (cloud Mac scripts in `mobile/ios/scripts/cloud-mac/`), screenshots on iPhone and iPad, light and dark, on the pull request

## 3. Records

- [x] 3.1 Decision in `docs/design-decisions.md`, changelog fragment `changelog.d/Added/native-projects-task-page.md`
- [ ] 3.2 Android follow-up (named in the pull request)
