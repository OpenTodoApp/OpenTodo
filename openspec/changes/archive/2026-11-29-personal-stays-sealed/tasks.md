# Tasks

## 1. Web

- [x] 1.1 `web/src/lib/e2ee.ts`: the held-project list with its key check (`personalProjects`, `keepSealed`, `seedSealedProjects`), checked on unlock and forgotten with `e2ee.enabled` in one transaction (D1, D4); verify `npm test -- personalStaysSealed`
- [x] 1.2 `web/src/lib/e2eeSync.ts`: the resolver reads the list; `prepareOutgoing` and `decryptIncoming` add projects on evidence; marked import ops are sealed whatever their scope (D1, D2, D5); verify `npm test -- personalStaysSealed importContent e2ee`
- [x] 1.3 `web/src/lib/sync.ts`: scopes stored before the page's operations are applied (D3); verify `npm test -- personalStaysSealed sync`
- [x] 1.4 `web/src/lib/attachments.ts`: file encryption and the file migration read the list (D1); verify `npm test -- personalStaysSealed attachments`
- [x] 1.5 The turn-off screen after a missing key record says that this device's projects are then written in plaintext (D4); verify `make i18n-check`
- [x] 1.6 `pending()` in `e2eeSync.ts` writes nothing back as plaintext while the account encrypts (D6); verify `npm test -- e2eeCoverage personalStaysSealed`
- [x] 1.7 Tests with real encryption: edits of tasks, notes, sections and comments, later edits, files, batch boundaries, a new device and its catch-up, a device that held a project before encryption was turned on elsewhere, a project created on the device, an exchange that stops part way, re-seed, shared projects, another account key, turning encryption off; verify `npm test -- personalStaysSealed`

## 2. Docs and checks

- [x] 2.1 `docs/e2ee.md` and `docs/security/threat-model.md`; verify `make docs` and `make docs-check`
- [x] 2.2 Changelog fragment `changelog.d/Changed/personal-stays-sealed.md`; verify `make repo-check`
- [x] 2.3 `make web`, `npx tsc -b`, `npm run lint`, the sync, ops, outbox and e2ee suites, `make bundle-budget`, `make openspec-validate`
