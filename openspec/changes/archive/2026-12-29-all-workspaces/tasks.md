## 0. Decision

- [x] 0.1 Maintainer picks an option (design.md, "Options") and answers Q1–Q4. If it is not A, revise this change with `/opsx:update` before applying. (A; answers in design.md, "Decisions of the maintainer")

## 1. Data

- [x] 1.1 `internal/sync/ops.go`: `user_prefs.all_workspaces_hidden` (string, default `""`); `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; `go test ./internal/sync/...`
- [x] 1.2 `web/src/lib/workspaces.ts`: the `*` choice for the current workspace, the fallback with one workspace, and `countedWorkspaces(list, hidden)` with the read and write rules of D3 (malformed, unknown ids kept); vitest

## 2. Combined views

- [x] 2.1 `web/src/lib/liveTasks.ts`: a combined list derived from `every` and the counted workspaces, memoised per snapshot; `useLiveTasks` returns it in combined mode for Today, Upcoming and the Calendar; vitest including a 10,000-task snapshot
- [x] 2.2 Sidebar and routes in combined mode: Today, Upcoming, Calendar only; other addresses switch workspaces through the existing cross-workspace rule; `?task=` does not switch; happy-dom tests
- [x] 2.3 Project chip with the workspace mark, workspace name for project-less tasks; happy-dom test that no row property is added
- [x] 2.4 Quick add default (default workspace's Inbox) in combined mode; vitest
- [x] 2.5 Feature switches (D5) and `calendars_hidden["*"]` (D6); tests from the spec's scenarios
- [x] 2.6 Switcher entry, palette command "Switch to All workspaces", keyboard path; Last used start view with `*`; happy-dom tests

## 3. Settings

- [x] 3.1 Settings → Workspaces → General: "Show in All workspaces" switch writing one `user_prefs` op, offline; happy-dom test
- [x] 3.2 Empty state when every workspace is left out

## 4. Phone

- [x] 4.1 Phone: the switcher entry (the drawer's workspace control) and the bottom bar per Q4 (tabs kept, the Inbox tab switches to the default workspace and carries no dot); happy-dom tests

## 5. Docs and checks

- [x] 5.1 `docs/all-workspaces.md` (its own page: `docs/workspaces.md` is at the 600-word limit) linked from the switcher's paragraph, with its screenshot scene; `make docs`, `make docs-check`
- [x] 5.2 Changelog fragment `changelog.d/Added/all-workspaces.md`
- [ ] 5.3 `make shots` at 1280 and 390 px, light and dark: switcher, Today, Week, Settings General tab; `ui-reviewer` review Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
- [x] 5.4 `npm test`, `npm run build`, `npm run typecheck`, `npm run lint` in `web/`; `go test ./...`; `make check`

