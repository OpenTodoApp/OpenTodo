## 1. Commands

- [x] 1.1 `internal/cli/cmd_labels.go`: `ot label list|add|rename|rm` on `/api/v1/labels`, registered in `app.go` and `commands.go` (`ot schema` golden updated); test `TestLabelCommands`, dry-run cases in `TestDryRunSendsNoWrites`

## 2. Docs and check

- [x] 2.1 docs/cli.md "Labels"; changelog fragment; `go test ./internal/cli`, `make openspec-validate`, `make docs-check`
