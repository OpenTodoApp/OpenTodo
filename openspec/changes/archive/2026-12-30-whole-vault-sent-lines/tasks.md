# Tasks

## 1. Build

- [x] 1.1 Reproduce with a shared sync vector (`whole-sent-lines`): before the fix each sent open task had a second task and a copy in `OpenTodo.md`
- [x] 1.2 Go engine: a sent line takes its task's id, keeps the app's project and values, a tick in the note completes; `[project:: Inbox]` for the Inbox; verify `go test ./internal/vault`
- [x] 1.3 Plugin engine the same; verify `npm test` and `npm run check` in `obsidian/` (budget 484 KB)
- [x] 1.4 Guides (`docs/vault.md`, `docs/obsidian.md`) and changelog fragment; verify `make docs-check`
- [x] 1.5 `make check`
