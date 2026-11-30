# OIDC accepts RS384, RS512, PS384 and PS512 identity tokens

## Why

Single sign-on fails against providers that sign identity tokens with a SHA-384 or SHA-512 RSA algorithm. ZITADEL signs every token of an instance with its one active web key, so with an RS512 key every sign-in is refused (`alg "RS512" not allowed`), and the choice cannot be changed per client. Keycloak and others can also be set to RS384 or RS512 per client. The `oidc-login` spec requires the signature to be verified but never named the algorithms; this change writes them down.

## What Changes

- Identity tokens signed with **RS384, RS512, PS384 or PS512** (RFC 7518 sections 3.3 and 3.5) are accepted, next to RS256, PS256, ES256 and EdDSA. They use the same RSA key type and checks as RS256 and PS256; only the digest differs.
- Unchanged: `none`, HMAC and every other algorithm are refused; the key must have the token's `kid`, the key type the algorithm needs, and, when the key names an `alg`, the same `alg`; RSA keys need at least 2048 bits.
- Docs: `docs/self-hosting/sso.md`, `docs/api.md` and `SECURITY.md` list the algorithms; changelog `### Fixed`.

Implemented by #2254.

## Out of scope

- ES384 and ES512 (P-384 and P-521 curves and their signature lengths), which would need their own change.
- Any other step of token verification, the provider configuration and the account mapping.

## Roadmap

Compatibility fix for single sign-on (ROADMAP "Real-world verification": single sign-on with real providers); no new roadmap item.

## Capabilities

### New Capabilities

### Modified Capabilities
- `oidc-login`: "Sign-in through the provider" names the accepted signature algorithms and how a key must match them.

## Impact

`internal/oidc/jwt.go` (a digest per RSA algorithm), `internal/oidc/oidctest` (signs with and advertises the new algorithms), the verification tests and fuzz seeds, the docs above. `crypto/sha512` is standard library: no new dependency, no op log, data model or environment variable change. **Not breaking.**
