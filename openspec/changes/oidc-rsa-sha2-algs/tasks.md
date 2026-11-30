## 1. Server

Implemented in #2254; tick each task once #2254 merges, then archive this change.

- [ ] 1.1 Accept RS384, RS512, PS384 and PS512 in `internal/oidc/jwt.go` with a digest per RSA algorithm, keeping the key type, JWK `alg`, 2048-bit and refusal checks. Verified by `go test ./internal/oidc -run TestVerifyIDTokenVectors` (accept each algorithm; refuse `none`, HS256 confusion, ES512, a key of another type).
- [ ] 1.2 The test provider (`internal/oidc/oidctest`) signs with the new algorithms and advertises them in discovery. Verified by `go test ./internal/oidc/...` and a `FuzzVerifyIDToken` run seeded with every accepted algorithm; `go test ./...`.

## 2. Docs

- [ ] 2.1 `docs/self-hosting/sso.md`, `docs/api.md` and `SECURITY.md` list the accepted algorithms. Verified by `make docs-check`.
- [ ] 2.2 Changelog fragment (`changelog.d/Fixed/oidc-rsa-sha2-algs.md` in #2254). Verified by `make repo-check`.
