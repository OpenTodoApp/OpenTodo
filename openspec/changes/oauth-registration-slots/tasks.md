## 1. Registration slots

- [ ] 1.1 `mcpoauth.PlatformShare()` (`MaxDynamicClients / len(Platforms)`, 66 today) and per-platform counts of dynamic clients read from their redirect addresses; verified by `go test ./internal/mcpoauth -run TestPlatformShare`
- [ ] 1.2 `Store.MakeRoom(ctx, platform)`: in one transaction, removes the oldest dynamic client with no grant (revoked ones included), no unexpired code, of the registering platform or of a platform above its share; reports when none is removable; verified by `go test ./internal/mcpoauth -run TestMakeRoom` (oldest of own platform; another platform kept at its share; authorized and revoked-grant clients kept; pending code kept; owner-created clients never counted or removed)
- [ ] 1.3 `handleOAuthRegister` calls it when the table is full and answers 503 `temporarily_unavailable` only when nothing is removable; each removal records `mcp_oauth.client_deleted` with `reason: evicted` and the platform; verified by `go test ./internal/httpapi -run 'TestOAuthRegisterFull|TestOAuthRegisterShares'` and the audit name list test
- [ ] 1.4 A registration flood of one platform from many addresses leaves a real authorization of another platform working end to end (register, authorize, exchange); verified by `go test ./internal/httpapi -run TestOAuthRegisterFloodKeepsOtherPlatform`
- [ ] 1.5 `go test ./...`

## 2. Docs and changelog

- [ ] 2.1 `docs/mcp.md`: dynamic registration keeps at most 200 clients, makes room by removing the oldest one never authorized, and keeps a share per platform; verified by `make docs && make docs-check`
- [ ] 2.2 Changelog fragment `changelog.d/Security/oauth-registration-slots.md`; verified by `make repo-check`
- [ ] 2.3 `openspec validate oauth-registration-slots --strict` and `make check`
