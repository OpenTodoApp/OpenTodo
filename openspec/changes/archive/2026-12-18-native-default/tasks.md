## 1. Apps

- [x] 1.1 Android `Prefs.nativeScreens` and iOS `Prefs.nativeScreens` read true and ignore writes (D1). Verified by the Android and iOS CI builds and tests (the frame tests drive `FrameSettings` and keep passing).

## 2. Web app

- [x] 2.1 The Native screens row shows only while the app reports it off (D2). Verified by `web/src/app/appearance.test.tsx`.

## 3. Docs

- [x] 3.1 `docs/android-app.md`, `docs/ios-app.md`, `mobile/README.md`, `changelog.d/Changed/native-default.md`. Verified by `make docs-check`.
