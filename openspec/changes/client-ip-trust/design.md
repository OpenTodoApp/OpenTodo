# Design

## Context

`clientIP` (`internal/httpapi/clientip.go`) reads `X-Forwarded-For` only from a trusted peer (default: loopback, private and link-local ranges, `internal/config/proxies.go`) and returns the nearest untrusted hop from the right. A hop that does not parse as an address is "not within" the trusted ranges and is therefore returned as the client, so any string becomes a fresh rate-limit key.

The default is right when a reverse proxy on a container network appends the client. It is wrong when the private peer is a gateway that forwards packets without a header: rootless Podman (slirp4netns, pasta), Docker's userland proxy, a NAT or port forwarder. Then the peer is the same for every client and the header, when present, is whatever the client wrote. `warnUnforwarded` already logs once when a trusted non-loopback peer sends no header, but it cannot tell a gateway from a proxy that occasionally omits it.

Limits today (`account-access`, "Brute-force protection"): failed password sign-ins 10 a minute per address (IPv6 per /64), 10 failures within 15 minutes per account (unknown emails included), persisted in `limit_windows` (`internal/ratelimit`).

## Decisions

### D1. An invalid hop ends the walk

Walking hops from the right, a hop that `netip.ParseAddr` rejects (after trimming; `unknown`, `host:port`, `[v6]`, garbage) stops the walk and the client is the last trusted hop read (the peer itself when the rightmost header entry is invalid). A valid untrusted hop to its right still wins, as today. The Cloudflare branch is unchanged.

A proxy that appends `address:port` (some cloud load balancers do) now collapses its clients onto its own address; the warning of D3 does not cover it, so task 1.1 checks the proxies the docs name and the docs mention it.

Rejected: **skip invalid hops and continue.** Everything left of an invalid entry was written by someone the server cannot vouch for.

### D2. Server-wide ceiling on failed password sign-ins

**Numbers.** 100 failed password sign-ins across all accounts and addresses within a fixed 15-minute window (the window of the per-account lock), counted in the same `limit_windows` store under one key. Second-factor and re-authentication failures are not counted (they need a correct password first).

Why 100 in 15 minutes: the per-account lock already stops guessing one account at 10 per 15 minutes; what it does not stop is trying a few passwords against many accounts from many addresses (spraying), which forged addresses make free. A household or team server sees a handful of typos a day; 100 failures in 15 minutes is one every 9 seconds, beyond any plausible typing, even on a tenant with hundreds of members. The ceiling bounds spraying to 9,600 guesses a day across the whole server whatever the attacker's addresses, about the rate of guessing 10 accounts flat out, while leaving normal use untouched.

**Behaviour at the ceiling.** Refusing every password sign-in would hand an attacker a switch to lock everyone out. Instead the server uses device cookies (as recommended by OWASP for this case): after every successful sign-in, the browser receives `ot_device`, an HttpOnly, `SameSite=Lax`, `Secure`-when-https cookie with a random id valid 180 days, stored as a hash next to the account id (table `sign_in_devices`: `device_hash`, `user_id`, `expires_at`; at most 20 per account, oldest dropped). While the ceiling is reached:

- a password sign-in whose browser presents a device cookie for the account named by the email is checked as usual (its failures still count per address, per account and toward the ceiling);
- any other password sign-in is refused with 429 `rate_limited` and `Retry-After` (seconds until the window ends), before the password is checked, so no guess is evaluated;
- passkeys, single sign-on, existing sessions, API tokens, app passwords and the apps' tokens are unaffected;
- the first refusal of a window records one `rate_limited` audit event with `reason: sign_in_ceiling` and logs one warning.

A person on a new browser during an attack waits at most 15 minutes, or uses a passkey or SSO. `ot login` with a password is a "new browser" and waits likewise; `ot auth set-token` works.

Rejected:

- **Slow every sign-in down (tarpit)** at the ceiling: delays real users as much as the attacker and holds connections open on a Raspberry Pi.
- **A ceiling on all sign-ins, successful ones included:** blocks people for nothing.
- **Exempting addresses that signed in before:** addresses are exactly what can be forged here.
- **Reusing `trusted_devices`:** those skip the second factor; mixing the two would widen that cookie's power.

### D3. Noticing a gateway whose clients write the header

A reverse proxy adds `X-Forwarded-For` to every request; a packet gateway adds it to none. A peer that sends both, with many different forwarded addresses, is a gateway whose clients write the header themselves. Per trusted peer other than loopback, the server counts within a rolling hour the requests without the header (up to 20) and the distinct forwarded client addresses, IPv6 per /64 (up to 20). When both reach 20 it:

- logs one warning per process naming the peer and `OPENTODO_TRUSTED_PROXIES`: "requests from <peer> arrive both with and without X-Forwarded-For and the forwarded addresses vary: clients behind this gateway can choose the address the server sees. Set OPENTODO_TRUSTED_PROXIES to your reverse proxy only, or to 127.0.0.1 when nothing forwards for this server.";
- adds the same message to the owner's configuration warnings (`config_warnings` in `GET /api/v1/me`) until the process restarts.

Memory: at most 16 peers tracked, 40 small entries each, reset hourly. Nothing is stored on disk or sent anywhere.

Rejected: **change the default to loopback only.** Coolify and Traefik reach the app from container networks; every such install would lose real client addresses.

## Data model impact

One additive table `sign_in_devices` (hashes only, server state, never synced, not in the export). No op, no change to existing tables. Offline behaviour and convergence are unaffected.

## Size impact

No dependency. Runtime memory: a few kilobytes for D3's counters. Container image unchanged.

## Interface budget

The owner's configuration notice in Settings (overview and Administration) already exists; D3 adds one message to it when it applies. No new row of chrome, property, destination, scroll region or shortcut. The sign-in screen shows the existing `rate_limited` message with the wait.

## Open questions

- Whether the ceiling should scale with the number of accounts on large hosted tenants (for example `max(100, accounts)`); kept fixed for a predictable rule.
