## 1. Server and CLI support

- [x] 1.1 Register `GET /api/v1/me` with `signedIn.Workspaces()` and return the reduced `{user: {id}, auth, encryption}` payload for workspace-limited tokens in `handleMe`; verified by `go test ./internal/httpapi -run "TestWorkspaceReachRoutes|TestMeWithWorkspaceLimitedToken"`
- [x] 1.2 Add CLI end-to-end test for `ot mcp --decrypt` with a workspace-limited token; verified by `go test ./internal/cli/... -run TestMCPDecryptWithWorkspaceLimitedToken`

## 2. OpenAPI, docs and validation

- [x] 2.1 Describe `GET /api/v1/me` as two `anyOf` response variants (full and reduced) in OpenAPI and document the reduced shape in `docs/api.md`; verified by `go test ./internal/httpapi -run "TestOpenAPI|TestV1Surface"`
- [x] 2.2 Add changelog fragment `changelog.d/Fixed/me-workspace-limited-token.md` and validate OpenSpec; verified by `node scripts/release/fragments.mjs --check` and `make openspec-validate`
