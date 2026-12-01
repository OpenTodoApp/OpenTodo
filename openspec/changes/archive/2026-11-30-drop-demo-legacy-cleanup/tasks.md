## 1. Specs

- [x] 1.1 Delta for `demo-mode`: "Demo accounts" removed, "Hidden owner and sandbox accounts" added without the upgrade cleanup. Verified by `make openspec-validate`.

## 2. Code and docs

- [x] 2.1 `legacyEmails`, `deleteLegacy`, its call in `Start` and `TestUpgradeDeletesSharedDemoAccount` removed; "Upgrading from the shared demo account" removed from `docs/self-hosting/demo.md`. Verified by `go vet ./internal/demo/...` and `go test -p 1 ./internal/demo/...`.

## 3. Check

- [x] 3.1 `make fmt-check`, `make deadcode`, `make modernize`, `make openspec-validate`, `make docs`, `make docs-check`.
