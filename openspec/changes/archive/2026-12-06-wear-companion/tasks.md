# Tasks

- [x] Add phone-side `WearSync` / `WearTransport` abstraction (`src/wear` Data Layer + `src/nowear` F-Droid no-op) and wire into `WidgetStore.publish` and `WidgetStore.clear`.
- [x] Add `mobile/android/wear` module to `settings.gradle.kts` with Compose for Wear OS, Tiles, Complications, and matching `applicationId` / `.debug` suffix.
- [x] Implement `WearSnapshotModel` (pure Kotlin, unit-tested), `WearSnapshotStore`, `WatchListenerService`, and `WatchMessenger`.
- [x] Implement Watch `MainActivity` (Today list, optimistic complete, voice Quick Add, Habits page), `OpenTodoTileService`, and `OpenTodoComplicationService`.
- [x] Verify `:app` and `:wear` unit tests, lint, `checkDependencies`, `openspec-validate`, and capture real Wear OS emulator screenshots.
