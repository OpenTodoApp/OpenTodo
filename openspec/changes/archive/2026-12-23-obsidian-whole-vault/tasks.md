## 1. Engine

- [x] 1.1 Whole-vault mode in `internal/vault` (`whole.go`): folders as projects, `[project:: …]`, line patching, OpenTodo.md, settings, backup, trash brake; shared vectors `whole-first-sync`, `whole-edits`, `whole-settings`, `whole-trash-brake` (`go test ./internal/vault`)
- [x] 1.2 The same in the plugin's engine (`obsidian/src/vault/whole.ts`); the shared vectors pass (`npm test` in obsidian/)

## 2. Commands and plugin

- [x] 2.1 `ot vault init --whole`, `ot vault sync --allow-trash`, `vault_trash`, schema golden (`go test ./internal/cli -run 'TestVaultWhole|TestSchema'`)
- [x] 2.2 Folder sync offers the whole vault with a preview; trash brake status and button; locales (`test/vault.test.ts`, `make i18n-check`)

## 3. Docs and checks

- [x] 3.1 `docs/vault.md`, `docs/obsidian.md`, `docs/cli.md`; changelog fragment; `make docs`, `make docs-check`
- [x] 3.2 `make check`
