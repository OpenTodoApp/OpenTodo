## 1. Contract and web app

- [x] 1.1 `ShellSidebarView.status` (`ShellSidebarStatus`, `ShellSyncSeverity`), generated — `make bridge-contract`
- [x] 1.2 `syncLine` shared by the web footer and the `sidebar` view; the view carries the line only while the sync needs attention, locked or not — `sidebarView.test.ts`, fixture `sidebar-offline.json`

## 2. Shells

- [x] 2.1 iOS: the line at the sidebar's foot, a tap sends `sync` — `ListSurfaceTests.testTheSidebarShowsTheSyncLineAndATapSyncs`
- [x] 2.2 Android: the same — `SidebarSurfaceTest.showsTheSyncLineAndATapSyncs`
- [ ] 2.3 On an iPad and an Android tablet simulator, offline with a change waiting: screenshots on the pull request

## 3. Records

- [x] 3.1 Changelog fragment `changelog.d/Added/native-sidebar-sync.md`
