## 1. The CLI

- [x] 1.1 `ot project add --parent` creates a sub-project; `ot project edit --parent <project>|none` moves it (`go test ./internal/cli -run TestProjectParent`)
- [x] 1.2 An archived parent, the project itself and its own sub-project are refused before any request (`TestProjectParent`)
- [x] 1.3 The schema and completion: `--parent` of a project command completes projects (`TestSchemaGolden`, `TestCompletionDynamic`)
- [x] 1.4 `docs/cli.md` (`make docs-check`)

## 2. Check

- [x] 2.1 `go test ./internal/cli`, `make openspec-validate`, `make docs-check`
