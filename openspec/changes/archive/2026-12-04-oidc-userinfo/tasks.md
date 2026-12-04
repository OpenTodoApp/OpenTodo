## 1. Server

- [x] 1.1 `internal/oidc/provider.go`: `userinfo_endpoint` in discovery (https only), `ExchangeTokens` with the bearer access token, `Userinfo`, `MergeUserinfo` (subject check, the token wins); `TestMergeUserinfo`; `go test ./internal/oidc/...`
- [x] 1.2 `internal/httpapi/oidc.go`: read UserInfo when the verified token has no email, log failures and go on; the fake provider's minimal-token mode and `/userinfo`; `TestOIDCUserinfoFillsMinimalIDToken` (created, subject mismatch, unverified, no endpoint, full token without a call); `go test ./internal/httpapi/...`

## 2. Docs

- [x] 2.1 `docs/self-hosting/sso.md`: the Authelia note says 4.39+ works without a claims policy; changelog fragment
