## 0. Decision

- [ ] 0.1 Maintainer picks an option (design.md, "Options") and answers Q1–Q4. If it is not A, revise this change with `/opsx:update` before applying.

## 1. Data

- [ ] 1.1 `internal/sync/ops.go`: `user_prefs.all_workspaces_hidden` (string, default `""`); `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; `go test ./internal/sync/...`
- [ ] 1.2 `web/src/lib/workspaces.ts`: the `*` choice for the current workspace, the fallback with one workspace, and `countedWorkspaces(list, hidden)` with the read and write rules of D3 (malformed, unknown ids kept); vitest

## 2. Combined views

- [ ] 2.1 `web/src/lib/liveTasks.ts`: a combined list derived from `every` and the counted workspaces, memoised per snapshot; `useLiveTasks` returns it in combined mode for Today, Upcoming and the Calendar; vitest including a 10,000-task snapshot
- [ ] 2.2 Sidebar and routes in combined mode: Today, Upcoming, Calendar only; other addresses switch workspaces through the existing cross-workspace rule; `?task=` does not switch; happy-dom tests
- [ ] 2.3 Project chip with the workspace mark, workspace name for project-less tasks; happy-dom test that no row property is added
- [ ] 2.4 Quick add default (default workspace's Inbox) in combined mode; vitest
- [ ] 2.5 Feature switches (D5) and `calendars_hidden["*"]` (D6); tests from the spec's scenarios
- [ ] 2.6 Switcher entry, palette command "Switch to All workspaces", keyboard path; Last used start view with `*`; happy-dom tests

## 3. Settings

- [ ] 3.1 Settings → Workspaces → General: "Show in All workspaces" switch writing one `user_prefs` op, offline; happy-dom test
- [ ] 3.2 Empty state when every workspace is left out

## 4. Phone

- [ ] 4.1 `web/src/phone`: the switcher entry and the bottom bar per Q4; happy-dom tests

## 5. Docs and checks

- [ ] 5.1 `docs/workspaces.md`: an "All workspaces" section; `make docs`, `make docs-check`
- [ ] 5.2 Changelog fragment `changelog.d/Added/all-workspaces.md`
- [ ] 5.3 `make shots` at 1280 and 390 px, light and dark: switcher, Today, Week, Settings General tab; `ui-reviewer` review
- [ ] 5.4 `npm test`, `npm run build`, `npm run typecheck`, `npm run lint` in `web/`; `go test ./...`; `make check`
