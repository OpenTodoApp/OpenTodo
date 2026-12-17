# Tasks

## 1. This change

- [x] 1.1 ROADMAP: add the umbrella under 0.21. Verify: `make docs` and `make docs-check` pass.
- [x] 1.2 `openspec validate family-in-opentodo --strict`. Verify: valid.

## 2. Steps

- [ ] 2.1 `family-module`: switch, home, ported logic and jobs, routes. Verify: Family's live tests run against it; `go test ./...`.
- [ ] 2.2 `family-tablet`: pairing and device session. Verify: auth tests for signed-out, wrong code, revoked.
- [ ] 2.3 `family-web`: the web app at `/family/`. Verify: `make bundle-budget` unchanged for OpenTodo; Family's e2e pass.
- [ ] 2.4 `family-notifications`: the three notices through OpenTodo's providers. Verify: tests with a fake push service.
- [ ] 2.5 `family-import`: bring a Family data folder in. Verify: one of the two test homes moved, checked with the owner.
- [ ] 2.6 The Family apps (OpenTodoFamily `native-apps`) connect to OpenTodo. Verify: that change's tasks.
