## 1. Conditions

- [ ] 1.1 The skipped device rows in `mobile/AUDIT.md` have a result, and the tester round (umbrella 8.5) meets D12. Verified by the recorded tables.

## 2. Release A

- [ ] 2.1 Android and iOS: on by default where nothing is stored (D1). Verified by a JVM test and an XCTest (no value: on; a stored off: off).
- [ ] 2.2 `docs/android-app.md`, `docs/ios-app.md`, `changelog.d/Changed/native-default.md`. Verified by `make docs-check`.

## 3. Release B

- [ ] 3.1 After one release of A with no regression report attributed to native screens: on for every install whose value was never set; "(beta)" removed. Verified by the same tests and the release notes.
