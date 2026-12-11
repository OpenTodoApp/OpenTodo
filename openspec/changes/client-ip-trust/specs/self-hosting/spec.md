# Spec Delta

## MODIFIED Requirements

### Requirement: Client address from trusted proxies only
The server SHALL believe `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto` and `CF-Connecting-IP` only from a trusted proxy peer: loopback, private and link-local networks when `OPENTODO_TRUSTED_PROXIES` is unset, otherwise the configured list. From any other peer, the peer is the client. From a trusted peer, the client SHALL be the nearest untrusted `X-Forwarded-For` hop read from the right (or `CF-Connecting-IP` at a trusted Cloudflare edge hop). Every limit and the audit log use it.

#### Scenario: Direct client forges the header
- **WHEN** a client on a public address connects directly and sends `X-Forwarded-For: 192.168.1.5`
- **THEN** the client is its own public address

#### Scenario: Local reverse proxy
- **WHEN** the variable is unset and a proxy on a container network (`172.18.0.3`) forwards a request with `X-Forwarded-For: 6.6.6.6, 203.0.113.4`
- **THEN** the client is `203.0.113.4`

#### Scenario: Every hop trusted
- **WHEN** the variable is unset and a proxy on a container network forwards a request with `X-Forwarded-For: 127.0.0.1, 192.168.1.20`
- **THEN** the client is `192.168.1.20`

#### Scenario: Forwarder that adds no header
- **WHEN** the variable is unset and requests arrive from `172.17.0.1` without `X-Forwarded-For`
- **THEN** the client is `172.17.0.1` and the log has one warning naming that address

#### Scenario: Cloudflare edge vouches for the client
- **WHEN** the value is `cloudflare` and a local proxy forwards a request whose nearest hop is a Cloudflare edge with `CF-Connecting-IP: 198.51.100.9`
- **THEN** the client is `198.51.100.9`

#### Scenario: Configured list replaces the default
- **WHEN** the variable is `192.0.2.0/24` and a request comes from `10.0.0.2` with `X-Forwarded-For: 203.0.113.4`
- **THEN** the client is `10.0.0.2`

### Requirement: Owner sees configuration warnings
`GET /api/v1/me` SHALL carry a `config_warnings` array (variable, message, ignored values) for the owner's session only, empty without warnings, including warnings the server finds while running. Admins, members and API tokens SHALL never receive it. The app SHALL show each warning to the owner at the top of the Settings overview and Settings → Administration, naming the ignored value or the cause and the fix. The data is server configuration, not synced; offline the notice is absent.

#### Scenario: Owner sees the typo
- **WHEN** an entry of `OPENTODO_TRUSTED_PROXIES` was ignored and the owner opens Settings
- **THEN** a notice names `OPENTODO_TRUSTED_PROXIES`, the ignored value and that the value must be corrected and the server restarted

#### Scenario: Others never see it
- **WHEN** an admin or member session, or any API token including the owner's, requests `GET /api/v1/me`
- **THEN** the response has no `config_warnings` and the app shows no notice

#### Scenario: Unauthenticated request
- **WHEN** `GET /api/v1/me` is requested without a session or token
- **THEN** the server answers 401 and reveals no warning

#### Scenario: Warning found while running
- **WHEN** the server noticed a gateway whose clients write their own `X-Forwarded-For` and the owner opens Settings
- **THEN** a notice names `OPENTODO_TRUSTED_PROXIES`, the peer address and the fix, until the server restarts

## ADDED Requirements

### Requirement: Forwarded hops a client could write
From a trusted peer, when every `X-Forwarded-For` hop is trusted, the client SHALL be the last entry, the one the nearest proxy appended, never an earlier entry the client could write. Reading from the right, a hop that is not a valid IP address SHALL end the walk, and the client SHALL be the nearest trusted hop read before it, the peer itself when the last entry is invalid; the invalid value SHALL never be used as the client.

#### Scenario: Invalid last entry
- **WHEN** the variable is unset and a request from `172.17.0.1` carries `X-Forwarded-For: not-an-address`
- **THEN** the client is `172.17.0.1`

#### Scenario: Invalid entry behind a proxy
- **WHEN** the variable is unset and a proxy on `172.18.0.3` forwards `X-Forwarded-For: 203.0.113.4, unknown, 10.0.0.7`
- **THEN** the client is `10.0.0.7`, the nearest trusted hop before the invalid one

#### Scenario: Valid untrusted hop still wins
- **WHEN** the variable is unset and a proxy on `172.18.0.3` forwards `X-Forwarded-For: garbage, 203.0.113.4`
- **THEN** the client is `203.0.113.4`

#### Scenario: Address with a port
- **WHEN** the variable is unset and a request from `172.17.0.1` carries `X-Forwarded-For: 203.0.113.4:5555`
- **THEN** the client is `172.17.0.1`

### Requirement: Warning for a trusted peer without forwarding
The first request from a trusted peer other than loopback that carries no `X-Forwarded-For` SHALL log one warning per process naming the peer and saying that every client behind that address shares it in limits and the audit log, and how to make the proxy append the header or narrow `OPENTODO_TRUSTED_PROXIES`.

#### Scenario: One warning per process
- **WHEN** many requests arrive from `172.17.0.1` without `X-Forwarded-For`
- **THEN** the log has exactly one such warning until the server restarts

### Requirement: Warning for a gateway whose clients write the header
When, within one hour, one trusted peer other than loopback sends at least 20 requests without `X-Forwarded-For` and requests naming at least 20 distinct forwarded client addresses (IPv6 per /64), the server SHALL log one warning per process and add an owner configuration warning, both naming the peer and `OPENTODO_TRUSTED_PROXIES` and saying to set it to the reverse proxy only, or to `127.0.0.1` when nothing forwards. The counts SHALL stay in memory and be bounded.

#### Scenario: Rootless container
- **WHEN** the variable is unset, clients reach the server through a gateway at `10.0.2.2` that adds no header, and some of them send `X-Forwarded-For` with 25 different addresses within an hour
- **THEN** the log has one warning naming `10.0.2.2` and `OPENTODO_TRUSTED_PROXIES`, and the owner sees the notice in Settings

#### Scenario: Reverse proxy that always forwards
- **WHEN** a proxy at `172.18.0.3` forwards every request with `X-Forwarded-For` for hundreds of different clients
- **THEN** no such warning is logged or shown

#### Scenario: Health checks from loopback
- **WHEN** the container's health check calls the server over loopback without the header while a proxy forwards the rest
- **THEN** no such warning is logged or shown
