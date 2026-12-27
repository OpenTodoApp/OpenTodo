# Tasks

## 1. Proposal

- [x] 1.1 The choice in `docs/design-decisions.md`; verify `make docs-check`
- [ ] 1.2 Stories `web/src/proposals/your-apps.stories.tsx`: sidebar, icon rail, phone drawer, Settings page with two apps and with none; verify `make proposal-shots NAME=your-apps` at 1280 and 390 px, light and dark, and the maintainer's yes to the settings page

## 2. Server

- [ ] 2.1 `user_prefs.apps` in the schema (One list of a person's apps); verify `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, then `go test ./internal/sync`
- [ ] 2.2 Parsing, limits, match, add, remove and drop in `internal/sync/apps.go` with `testdata/apps.vectors.json`, listed in `docs/contracts.md`; verify `go test ./internal/sync -run TestApps` and `make repo-check`
- [ ] 2.3 The three routes with their policies, the limited token's narrow write and the demo refusal (Apps read the list and add themselves); verify `go test ./internal/httpapi -run 'TestApps|TestWorkspaceReachRoutes'` with a case for each error of the table, and the route matrix
- [ ] 2.4 Revoking a token drops its entry (Disconnected); verify `go test ./internal/httpapi -run TestAppsRevoke`
- [ ] 2.5 `docs/api.md` and `docs/sync.md`; verify `make docs-check` and `go test ./...`

## 3. Web

- [ ] 3.1 `web/src/lib/apps.ts` on the shared vectors, addresses checked before they are drawn; verify `npx vitest run src/lib/apps.test.ts`
- [ ] 3.2 The row in the sidebar, the icon rail and the drawer (Your apps at the foot of the sidebar); verify `npx vitest run src/app/yourApps.test.tsx`, `node scripts/e2e-layout.mjs`, and `make shots` at 1280 and 390 px, light and dark, with no app and with two
- [ ] 3.3 Settings → Integrations → Your apps, with its words in every language (Your apps in Settings); verify `npx vitest run src/app/yourAppsSettings.test.tsx` and `make ui-lint`
- [ ] 3.4 `npm test`, `npm run build` and `make bundle-budget`

## 4. Close

- [ ] 4.1 A page for people in `docs/`, `docs/interface-guide.md` (Sidebar), `changelog.d/Added/your-apps.md`; verify `make docs` and `make docs-check`
- [ ] 4.2 Security review of the diff, with a "Security" section in the pull request; `make check`; `openspec validate --all --strict`; archive

## 5. The other apps, in their repositories

- [ ] 5.1 A change in OpenTodoRead for The same row in every app of the family, once a release has the routes; verify that change is archived there
- [ ] 5.2 The same in OpenTodoFamily, with no row on the shared tablet and for helpers; verify that change is archived there
