# Tasks

- [x] 1.1 Copy, refusal and lock in `internal/store/upgradecopy.go`; `OPENTODO_UPGRADE_COPY` in `internal/config`. Verified by `go test ./internal/store ./internal/config`.
- [x] 1.2 Every released version's data is copied before it is upgraded. Verified by `go test ./internal/tenant -run TestUpgradeFromEveryRelease`.
- [x] 1.3 `opentodo restore` and the safety copies take an upgrade copy. Verified by `go test ./internal/backup -run TestRestoreUpgradeCopy`.
- [x] 1.4 The released 1.20.0, this build, then a build that knows fewer migrations, on one data directory: copied, upgraded, refused, restored, started. Verified by running them.
- [x] 2.1 Docs, `.env.example`, `docker-compose.yml`, changelog. Verified by `make docs` and `make docs-check`.
- [x] 2.2 `make check` passes.
