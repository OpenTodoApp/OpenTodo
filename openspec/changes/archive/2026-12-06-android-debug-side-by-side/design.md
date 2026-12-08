# Design

## Decisions
- **D1 — Debug-only suffix.** Configure `applicationIdSuffix = ".debug"` and `versionNameSuffix = "-debug"` exclusively inside the `debug` build type while leaving `release` untouched and first inside `buildTypes`.
- **D2 — Debug resources.** Override `app_name` to `OpenTodo Debug` and static shortcut target packages to `app.opentodo.debug` under `mobile/android/app/src/debug/res/`.
- **D3 — Data model & size.** No server, op-log, dependency, or release APK impact (0 bytes added to release).
