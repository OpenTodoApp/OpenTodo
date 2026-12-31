# Tasks

## 1. The setting and the rule

- [x] 1.1 `out_of_anytime` in `internal/sync/ops.go` `Schema`; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; `go test ./internal/sync`
- [x] 1.2 The rule in `web/src/lib/anytimeProjects.ts` and `internal/inbox/projects.go`, with shared vectors; verify with vitest `anytimeProjects.test.ts` and `go test ./internal/inbox`

## 2. The app

- [x] 2.1 Anytime (open, incremental and Completed) leaves the tasks out; verify with vitest `listGroups.test.ts`
- [x] 2.2 First task per project leaves the project out; verify with vitest `methodViews.test.tsx`
- [x] 2.3 "Show in Anytime" in the project menu and the palette, with Undo, disabled where a project above decides; verify with vitest `anytimeSetting.test.tsx`
- [x] 2.4 The on-device assistant's `list_tasks`; verify with vitest `readTools.test.ts`

## 3. API, assistants, command line

- [x] 3.1 REST carries it, refuses a non-boolean, an editor and an anonymous request; verify with `go test ./internal/httpapi`
- [x] 3.2 `update_project`, project output and `list_tasks`; verify with `go test ./internal/agenttools`
- [x] 3.3 `ot project edit --no-anytime` and `ot list --anytime`; verify with `go test ./internal/cli`

## 4. Docs and checks

- [x] 4.1 Guides, API reference, contracts table; `make docs`, `make docs-check`
- [x] 4.2 Changelog fragment, text in every shipped language; `make i18n-check`
- [x] 4.3 Before and after shots at 1280 and 390 px, light and dark, in the pull request
