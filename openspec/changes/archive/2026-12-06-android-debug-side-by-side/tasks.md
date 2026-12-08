# Tasks

- [x] Configure `applicationIdSuffix = ".debug"` and `versionNameSuffix = "-debug"` in `mobile/android/app/build.gradle.kts` (`./gradlew :app:assembleDebug` and `node --test scripts/repo-checks.test.mjs`)
- [x] Add debug-only launcher name and static shortcuts under `mobile/android/app/src/debug/res/` (`./gradlew :app:lintDebug`)
- [x] Document side-by-side debug installs in `mobile/README.md` (`make openspec-validate`)
