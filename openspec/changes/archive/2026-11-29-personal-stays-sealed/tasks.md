# Tasks

## 1. Web

- [x] 1.1 `web/src/lib/e2ee.ts`: the sealed-project list (`personalProjects`, `holdPersonalProjects`, `keepSealed`), forgotten by `setEnabled(false)` (D1, D3); verify `npm test -- personalStaysSealed`
- [x] 1.2 `web/src/lib/e2eeSync.ts`: the resolver reads the list, `prepareOutgoing` records personal projects before each batch and seals marked import ops whatever their scope (D1, D2, D4); verify `npm test -- personalStaysSealed importContent e2ee`
- [x] 1.3 `web/src/lib/attachments.ts`: file encryption and the file migration read the list (D1); verify `npm test -- personalStaysSealed attachments`
- [x] 1.4 Tests with real encryption: a membership after the write (tasks, notes, sections, comments), later edits, batch boundaries, re-seed, a project first received as shared, turning encryption off; verify `npm test -- personalStaysSealed` fails without 1.1 to 1.3 and passes with them

## 2. Docs and checks

- [x] 2.1 `docs/e2ee.md` and `docs/security/threat-model.md`; verify `make docs` and `make docs-check`
- [x] 2.2 Changelog fragment `changelog.d/Security/personal-stays-sealed.md`; verify `make repo-check`
- [x] 2.3 `make web`, `npx tsc -b`, `npm run lint`, the sync, ops, outbox and e2ee suites, `make bundle-budget`, `make openspec-validate`
