## 1. Client address

- [ ] 1.1 `clientIP`: an `X-Forwarded-For` hop that is not a valid IP address ends the walk and the nearest trusted hop read is the client; check that Traefik, Caddy, nginx and Cloudflare Tunnel append bare addresses; verified by `go test ./internal/httpapi -run 'TestClientIP|FuzzClientIP'` (cases of the "Forwarded hops a client could write" scenarios; the fuzz target asserts the result is always a valid address)
- [ ] 1.2 The warning for a trusted peer without forwarding keeps its behaviour under its own requirement; verified by `go test ./internal/httpapi -run TestWarnUnforwarded`

## 2. Server-wide ceiling

- [ ] 2.1 Migration `internal/store/migrations/00NN_sign_in_devices.sql` (`device_hash`, `user_id`, `expires_at`, index on `user_id`); deleted with the account; verified by a migration test in `internal/store` (`go test ./internal/store`)
- [ ] 2.2 The device cookie set after every successful sign-in (password, passkey, SSO, app sign-in confirmation), at most 20 per account; verified by `go test ./internal/httpapi -run TestDeviceCookie`
- [ ] 2.3 The ceiling (100 failed password sign-ins per 15 minutes, one key in `limit_windows`): refusal with 429 `rate_limited` and `Retry-After` before the password is checked, admission with a device cookie for the named account, one audit event and one log line per window, kept across a restart; verified by `go test ./internal/httpapi -run 'TestSignInCeiling'` and `go test ./internal/ratelimit`
- [ ] 2.4 `go test ./...`

## 3. Gateway warning

- [ ] 3.1 Per trusted non-loopback peer, bounded counters of requests without the header and distinct forwarded addresses (IPv6 per /64) in a rolling hour; at 20 and 20, one log warning and an owner configuration warning naming the peer and `OPENTODO_TRUSTED_PROXIES`; verified by `go test ./internal/httpapi -run 'TestGatewayWarning|TestConfigWarnings'` (rootless case warns; a proxy that always forwards and loopback health checks do not)
- [ ] 3.2 The notice in Settings at 1280 and 390 px, light and dark; verified by `npm test` and `npm run build` in web/ (only if the notice component needs a change), `make shots`

## 4. Docs and changelog

- [ ] 4.1 `docs/self-hosting/docker.md` gains "Rootless containers and NAT" (when clients reach OpenTodo through a gateway that adds no header, set `OPENTODO_TRUSTED_PROXIES` to the reverse proxy only, or to `127.0.0.1` when nothing forwards; what the warning means); `podman.md` links to it; `configuration.md` and `docs/security/` describe the ceiling and the device cookie; verified by `make docs && make docs-check`
- [ ] 4.2 Changelog fragment `changelog.d/Security/client-ip-trust.md`; verified by `make repo-check`
- [ ] 4.3 `openspec validate client-ip-trust --strict` and `make check`
