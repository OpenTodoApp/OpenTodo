## 1. Engine

- [x] 1.1 Go: a whole vault cuts the line of a task trashed in the app, counts it in the brake, holds only emptied notes; shared vector `whole-deletions` (`go test ./internal/vault`)
- [x] 1.2 Plugin engine: the same; the shared vectors pass (`npm test` in obsidian/)

## 2. Commands and plugin

- [x] 2.1 `vault_trash` message names lines to cut (`go test ./internal/cli`)
- [x] 2.2 Plugin status and button for lines to cut; locales; budget (`npm test`, `npm run build` in obsidian/)

## 3. Docs and checks

- [x] 3.1 `docs/vault.md`, `docs/obsidian.md`; changelog fragment; `make docs`, `make docs-check`
- [x] 3.2 `make check`
