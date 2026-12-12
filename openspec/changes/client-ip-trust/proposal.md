# Proposal

## Why

Every per-address limit and the audit log use the client address that `clientIP` works out. By default the server believes `X-Forwarded-For` from loopback and private networks, which is right behind Coolify, Traefik or Caddy on a container network. It is wrong when nothing on that network forwards: behind rootless Podman or Docker, Docker's userland proxy, or a NAT without a reverse proxy, every client arrives from one private gateway address, and the header a client writes itself is believed. Per-address limits then count whatever address the client chose. This change closes that gap without changing the default that Coolify and most proxied installs rely on:

- a forwarded hop that is not an address is never taken as the client;
- failed password sign-ins have a ceiling for the whole server, so no choice of addresses multiplies the guesses;
- the server notices the pattern of a gateway whose clients write their own header, and tells the owner which setting fixes it.

## What Changes

- **Invalid hop ends the walk.** Reading `X-Forwarded-For` from the right, a hop that is not a valid IP address stops the walk, and the client is the nearest trusted hop read so far.
- **A server-wide ceiling on failed password sign-ins**, in addition to the per-address and per-account limits: 100 failures across all accounts within 15 minutes. While the ceiling is reached, a password sign-in is checked only from a browser that has signed in to that account before (a known-device cookie); any other password sign-in gets 429 `rate_limited` with `Retry-After` before the password is checked. Successful sign-ins never count; passkeys, single sign-on, sessions, API tokens and the apps' tokens are unaffected.
- **A warning when a gateway's clients write their own header.** When one trusted peer other than loopback sends, within an hour, both many requests without `X-Forwarded-For` and many with varied forwarded addresses, the server logs one warning and shows the owner a configuration notice naming `OPENTODO_TRUSTED_PROXIES` and the peer.
- **Docs:** a "Rootless containers and NAT" section in `docs/self-hosting/docker.md`, linked from `podman.md`, saying when to set `OPENTODO_TRUSTED_PROXIES` (to the proxy only, or to `127.0.0.1` when nothing forwards), and the ceiling in `docs/security/`.

No new environment variable, not **BREAKING**: the default trusted ranges stay.

## Out of scope

- Changing the default trusted proxies (Coolify and Traefik reach the app from `10.x` and `172.x`).
- Ceilings for other anonymous routes (reset links, invitations, registration); they keep their per-address windows.
- A CAPTCHA or proof of work.
- Detecting forged headers behind a real reverse proxy that passes them on (the proxy's own configuration).

## Roadmap

No `ROADMAP.md` item covers it. It is hardening from an internal review of the server, in the area of the threat model of `external-security-review` (1.0 "Trust", attacker "anonymous internet").

## Capabilities

### Modified Capabilities

- `self-hosting`: "Client address from trusted proxies only" ends the walk at an invalid hop; its warning for a peer without forwarding becomes its own requirement; a new warning for a peer whose clients write the header; "Owner sees configuration warnings" includes warnings found while running.
- `account-access`: a new requirement for the server-wide ceiling on failed password sign-ins and the known-device cookie.

## Impact

- `internal/httpapi/clientip.go`, the sign-in limiter (`internal/httpapi/accountlock.go`, `internal/auth` limits store), a new small table for known devices, the configuration warnings in `GET /api/v1/me`, `docs/self-hosting/docker.md`, `podman.md`, `docs/security/`.
- Interface: the owner's existing configuration notice shows one more message; no new chrome.
