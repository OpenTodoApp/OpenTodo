## 1. Engine

- [x] 1.1 `Format`, SilverBullet line parse and print, `*` and custom states, `+ [ ]` notes (`go test ./internal/vault -run SilverBullet`, `FuzzSilverBulletLine`, `FuzzSilverBulletDoc`)
- [x] 1.2 Page beside its sub-projects' folder, `Library/` fenced, parents from folders (`TestSilverBulletVault`)
- [x] 1.3 State version 3 for SilverBullet only, unknown format refused, TaskNotes refused (`TestSilverBulletRefusals`, `TestStateVersionTwo`)
- [x] 1.4 Obsidian unchanged: the shared line and sync vectors and every existing vault test pass (`go test ./internal/vault`)

## 2. Commands

- [x] 2.1 `ot vault init --format`, refused with `--whole`; `ot vault watch --quiet` (`go test ./internal/cli -run Vault`)

## 3. Docs and checks

- [x] 3.1 `docs/vault.md`, `docs/cli.md`; changelog fragment; `make docs`, `make docs-check`
- [x] 3.2 `make check`
