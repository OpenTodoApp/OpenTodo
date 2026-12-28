## 1. Seed

- [x] 1.1 Notes, habits with kept days, the Waiting follow-up routine, tracked time, People on with three people, a circle and a link in `internal/demo/seed.go`; verified by `go test ./internal/demo -run TestSandboxSeedThroughOps` (counts per entity, a habit's streak, People on)
- [x] 1.2 `docs/self-hosting/demo.md` lists the new sample data; verified by `make docs-check`

## 2. Check

- [x] 2.1 A demo sandbox opened in the app shows Notes, Habits, Routines, People and a task's tracked time with content (shots at 1280 and 390); `go test ./internal/demo ./internal/httpapi`
