# Tasks

## 1. Engine

- [x] 1.1 Read and write a whole vault's lines in its format, with the space's tag as the filter, no folder projects and no `OpenTodo.md` (`go test ./internal/vault -run SilverBulletSpace`)
- [x] 1.2 Skip folders that are vaults of their own, hidden folders and `Library/` in a space (`TestSilverBulletSpace`)
- [x] 1.3 Origin from the page, sealed for an encrypted account (`TestSilverBulletSpace`, `TestSilverBulletSpaceEncrypted`)
- [x] 1.4 State version 4 for a space (`TestSilverBulletSpace`, `TestStateVersionTwo`)

## 2. Command line

- [x] 2.1 `ot vault init --whole --format silverbullet [--tag]`, `--tag` refused elsewhere (`go test ./internal/cli -run 'VaultInitSilverBullet|Schema'`)

## 3. App and docs

- [x] 3.1 The app names the provider SilverBullet (`web/src/lib/taskOrigin.test.ts`)
- [x] 3.2 `docs/vault.md` and `docs/cli.md`, changelog fragment (`make docs-check`)
- [x] 3.3 Independent review that nothing outside the tagged lines changes, findings fixed: shared-project origin on an encrypted account, a tagged line under an untagged one, a copied line keeping its project, templates (`TestSilverBulletSpaceReview`)
- [x] 3.4 Local checks: `go test ./internal/vault ./internal/cli ./internal/origin`, staticcheck, modernize, `make docs-check`, `openspec validate --strict`; CI runs `make check`
