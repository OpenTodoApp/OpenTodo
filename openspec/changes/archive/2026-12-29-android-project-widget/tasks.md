# Tasks

## 1. Published data

- [x] 1.1 `shellProjects` publishes the sidebar's projects in its order, at most 50, each with its count and first 20 open tasks, subtasks after their parent; locked: counts only. Verified: `web/src/lib/shellPublish.test.ts` (`npx vitest run`).
- [x] 1.2 The shared bridge fixtures `widget.json` and `widget-locked.json` carry the projects. Verified: `web/src/lib/shellBridge.fixture.test.ts`.

## 2. Android widget

- [x] 2.1 `WidgetModel` reads the projects, lists a chosen project's rows, finds and prunes its ticks. Verified: `./gradlew :app:testDebugUnitTest` in CI (`WidgetModelTest`, `BridgeFixtureTest`).
- [x] 2.2 `ProjectWidget`, `ProjectListService` and `ProjectPickActivity`: the title opens the picker, each widget keeps its own project, the list, circles, count, quick add and "+ N more". Verified: `:app:lintDebug`, `:app:checkTranslations`, `:app:assembleDebug`, `WidgetColorTest`; `ProjectWidgetTest` (two widgets, each its own project) in CI's `:app:connectedDebugAndroidTest`.
- [ ] 2.3 A check on a real Android phone: add two Project widgets, pick a project in each, switch one from its title, complete a task (after the merge; a cloud session has no Android SDK). Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 3. Docs, release

- [x] 3.1 Docs: the Android app's Widgets section names the Project widget. Verified: `make docs-check`.
- [x] 3.2 Changelog fragment `changelog.d/Added/android-project-widget.md`. Verified: `make repo-check`.
