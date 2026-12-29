## 1. Local startup

- [x] 1.1 Open a matching local account in the visible Android shell while status is pending. Test ownership, stale answers, lock and enrolment, and sync timing in the web suite.
- [x] 1.2 Start Android details directly while keeping normal launcher restoration. Verify with a saved list in Android tests and document the new behavior.
- [x] 1.3 Compare native startup variants in the emulator. Test loading the requested phone code in parallel, verify the timing and keep changes that improve the route to content.

## 2. Task links to habits

- [x] 2.1 Reproduce the extra editor request in phoneLink.test.ts and on an Android emulator. Cover habit series, ordinary tasks, occurrences and locked accounts.
- [x] 2.2 Verify the local checks come before screen selection with the phoneLink, startOnWeakNetwork and task page tests.
- [x] 2.3 Compare the same signed APK on the emulator with the previous and updated web app. Inspect requests for the habit page and the ordinary task editor.

## 3. Integration

- [x] 3.1 Benchmark fast and delayed status reads on the emulator. Run Android tests and lint, `npm test`, `npm run build`, `make bundle-budget`, `make check` and validate the spec.
