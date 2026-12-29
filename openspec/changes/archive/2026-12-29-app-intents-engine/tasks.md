iOS tasks run `make ios` on the CI's macOS runner. The device rows run on the owner's iPhone through TestFlight.

## 1. Web

- [x] 1.1 The `find` query (`text`, `project`, `due`, at most 20 results) in the contract and `findQuery.ts`, answered from local data; locked gives none. Verified by `findQuery.test.ts` and the contract fixtures.

## 2. iOS

- [x] 2.1 `TaskEntity` and the three intents (D1, D2), with Siri phrases in the six languages. Verified by XCTests with a fake run (found, ambiguous, gone, locked, timeout).
- [x] 2.2 `make ios` and the full CI pass. Verified by their exit codes.

## 3. Check and document

- [ ] 3.1 Device rows on the iPhone: each intent by voice and from Shortcuts, offline, locked. Verified by each row's result. Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
- [x] 3.2 `docs/ios-app.md` (Siri and Shortcuts) and `changelog.d/Added/app-intents-engine.md`. Verified by `make docs-check`.
