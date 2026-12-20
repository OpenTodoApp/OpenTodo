# Tasks

- [x] 1.1 Register `GET /api/v1/me` as workspace-aware and answer a limited token with the allowlisted members only; verified by `TestMeForWorkspaceLimitedToken` and `TestWorkspaceReachRoutes` (`go test ./internal/httpapi`)
- [x] 1.2 `ot encryption status` and `ot mcp --decrypt` start with a limited agent token and decrypt only its workspace; verified by `TestMCPBridgeDecryptsWithWorkspaceToken` (`go test ./internal/cli`)
- [x] 1.3 Document the reduced answer in `docs/api.md` and the setup in `docs/mcp.md`; `make docs-check`
