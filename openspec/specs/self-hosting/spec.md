# self-hosting Specification

## Purpose
Defines the deployment contract: one small container, one data directory, configuration through optional environment variables, health reporting, how configuration problems are reported, security headers and compatibility with Coolify and plain Docker Compose.

## Requirements

### Requirement: Single container, single binary
The server SHALL ship as one container image containing one statically linked binary that serves both the API and the web app. The image SHALL run as a non-root user, SHALL contain no shell or package manager, and the compressed image SHALL stay under 50 MB.

#### Scenario: Run with no arguments
- **WHEN** the container starts with no configuration
- **THEN** it listens on port 8080 and serves the app and API on the same origin

#### Scenario: Listen port from the environment
- **WHEN** the container is started with `OPENTODO_PORT=7610`
- **THEN** it listens on port 7610, keeping the host from `OPENTODO_ADDR`, and the health check probes port 7610

#### Scenario: Invalid listen port
- **WHEN** `OPENTODO_PORT` is not a port from 1 to 65535
- **THEN** the process exits non-zero with a message naming `OPENTODO_PORT`

### Requirement: One data directory
All persistent state SHALL live under the configured data directory (`/data` in the image). Backing up that directory SHALL be sufficient to restore everything.

#### Scenario: Restore from a copy
- **WHEN** the data directory is copied to a new host and the container is started there
- **THEN** all accounts, projects, tasks and tokens are available

### Requirement: Schema migrations
The server SHALL apply embedded database migrations automatically at startup and SHALL refuse to start if a migration fails. It SHALL record the name of every applied migration file, and SHALL log an error naming any file numbered below an applied migration that was never applied, instead of skipping it silently. The repository checks SHALL fail a change that adds a migration not numbered above every migration on the main branch.

#### Scenario: Upgrade
- **WHEN** a newer image starts against a data directory from an older version
- **THEN** pending migrations run before the server accepts requests

#### Scenario: Migration merged below the current version
- **WHEN** the server starts with a migration file numbered below the database's version that was never applied
- **THEN** it logs an error naming that file

### Requirement: Optional configuration only
Every setting SHALL be an `OPENTODO_*` environment variable with a working default: `ADDR`, `DATA_DIR`, `BASE_URL`, `ALLOW_SIGNUP`, `SESSION_DAYS`, `LOG_LEVEL`. Invalid values SHALL stop startup with a clear message, except `OPENTODO_TRUSTED_PROXIES`, whose invalid entries are ignored with a warning (requirement "Lenient trusted proxies"). `OPENTODO_BASE_URL` SHALL be an origin: a scheme, a host, an optional port and an empty path or `/`, with no query or fragment; any other value SHALL stop startup with a message that names the variable and says OpenTodo needs its own origin, because it cannot be served below a path.

#### Scenario: Invalid value
- **WHEN** `OPENTODO_SESSION_DAYS=abc` is set
- **THEN** the process exits non-zero with a message naming the variable

#### Scenario: Base URL with a path
- **WHEN** `OPENTODO_BASE_URL=https://example.test/absproxy/18082/` is set
- **THEN** the process exits non-zero with a message naming `OPENTODO_BASE_URL` and saying that OpenTodo needs its own origin, such as a subdomain or a port

#### Scenario: Base URL with a trailing slash
- **WHEN** `OPENTODO_BASE_URL=https://todo.example.com/` is set
- **THEN** startup succeeds and the base URL is `https://todo.example.com`

### Requirement: Outgoing email from the environment
Outgoing email SHALL be configured by the optional `OPENTODO_SMTP_HOST`, `_SECURITY`, `_USER`, `_PASSWORD` (or `_PASSWORD_FILE`) and `_FROM`; `HOST` and `FROM` are required together, `USER` and a password together, and each one set locks its field in Settings.

#### Scenario: Partial SMTP configuration
- **WHEN** `OPENTODO_SMTP_HOST` is set without `OPENTODO_SMTP_FROM`, or `OPENTODO_SMTP_USER` without a password
- **THEN** the process exits non-zero with a message naming the missing variable

#### Scenario: SMTP from the environment only
- **WHEN** `OPENTODO_SMTP_HOST=smtp.example.com:587` and `OPENTODO_SMTP_FROM=todo@example.com` are set and nothing was stored in Settings
- **THEN** outgoing email is configured with STARTTLS, the authentication status reports it enabled, and the Outgoing email panel shows both fields as managed by the environment

#### Scenario: Password from a file
- **WHEN** `OPENTODO_SMTP_PASSWORD_FILE` names a readable file
- **THEN** its content without the trailing line break is the password and it never appears in the process environment listing of a child or in logs

### Requirement: Health check
The binary SHALL offer a `healthcheck` subcommand that exits 0 only when the local server answers `/healthz` with 200, so container platforms without curl can probe it.

#### Scenario: Container health
- **WHEN** the orchestrator runs the configured health check
- **THEN** it succeeds while the server is up and fails when the database is unavailable

### Requirement: Coolify-compatible compose file
The repository SHALL include a `docker-compose.yml` that Coolify can deploy from the repository URL with no manual variables: it SHALL declare the magic domain variable for the service port, pass the generated public URL as `OPENTODO_BASE_URL`, mount a named volume on `/data`, and define a health check. The same file SHALL work with plain `docker compose up`. It SHALL publish the host port on every interface by default and let the operator choose the address with `OPENTODO_BIND`, and its comments SHALL name `127.0.0.1` as the safer choice behind a reverse proxy on the same machine.

#### Scenario: Deploy on Coolify
- **WHEN** the repository is added as a Docker Compose resource in Coolify and deployed
- **THEN** the app is reachable on the assigned HTTPS domain and the owner setup screen appears

#### Scenario: Home server on the LAN
- **WHEN** someone runs `docker compose up -d` with no `.env` on a NAS or home server
- **THEN** `http://localhost:8080` opens the app and other devices on the network reach it at the host's address and port

#### Scenario: Behind a reverse proxy on the same machine
- **WHEN** the operator sets `OPENTODO_BIND=127.0.0.1` in `.env` and starts the stack
- **THEN** the proxy on that machine reaches the app and other machines cannot reach port 8080 directly

### Requirement: Security headers
Responses SHALL carry a Content-Security-Policy restricting scripts, connections and frames to the app's own origin, plus `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a same-origin referrer policy, and a `Permissions-Policy` that denies the camera and allows geolocation for the app's own origin only. While the owner allows the on-device assistant (OpenSpec `in-app-assistant`), `connect-src` SHALL additionally list exactly the API origins of the providers the owner allowed and the owner's model server origins, never a wildcard; otherwise it SHALL be `'self'` only. The service worker SHALL serve the app shell with the latest policy the server sent. When `OPENTODO_BASE_URL` is https, every response SHALL also carry `Strict-Transport-Security: max-age=31536000`, without `includeSubDomains` or `preload`; without an https base URL it SHALL NOT be sent.

#### Scenario: Headers present
- **WHEN** the app shell is requested
- **THEN** the response includes the Content-Security-Policy with `script-src 'self'` and `frame-ancestors 'none'`

#### Scenario: HSTS with an https base URL
- **WHEN** `OPENTODO_BASE_URL` is `https://todo.example.com` and any route is requested
- **THEN** the response has `Strict-Transport-Security: max-age=31536000`, and a server without a base URL sends no such header

#### Scenario: Geolocation for the app only
- **WHEN** the app shell is requested
- **THEN** the `Permissions-Policy` header allows `geolocation` for `self` and denies `camera`, so the browser can ask the user for their position on the app's own pages and on no embedded page

#### Scenario: On-device assistant origins
- **WHEN** the owner allows the on-device assistant with Anthropic and the model server origin `http://localhost:11434`, and the app shell is requested
- **THEN** `connect-src` is `'self' https://api.anthropic.com http://localhost:11434`, and after the owner turns the switch off it is `'self'` again

#### Scenario: Cached shell follows the server
- **WHEN** the owner turned the switch on after the service worker cached the app shell and the page is loaded twice
- **THEN** the second load carries the new policy without a new release

### Requirement: No telemetry
The server and client SHALL make no network requests to third parties and SHALL collect no usage data, with two exceptions: the map provider, and the model provider a user of an encrypted account set up for the on-device assistant while the owner allows it. The only outbound requests the server makes SHALL be to destinations the owner or a user explicitly configured (such as a backup destination or a webhook endpoint) and, while maps are on, to the map provider (OpenStreetMap-based by default, changeable or turned off by the owner, OpenSpec `task-locations`). None of them SHALL carry usage data beyond the configured payload, and map requests SHALL carry no account information. The browser SHALL never contact the map provider directly, and SHALL contact a model provider only for an on-device assistant turn or connection test the user started.

#### Scenario: Network audit
- **WHEN** the app is used for a session with the network inspected, no integration is configured and no map is shown
- **THEN** every request goes to the server's own origin

#### Scenario: Only configured destinations
- **WHEN** the owner has configured a backup destination, has turned maps off, and the server's outbound traffic is inspected
- **THEN** every outbound request goes to that destination and to nothing else

#### Scenario: Maps on by default
- **WHEN** a server with default settings shows a user a task's map and the server's outbound traffic is inspected
- **THEN** the only outbound requests besides configured destinations go to the default map tile provider, carry no cookie, token or user address, and the browser's own requests all go to the server's origin

#### Scenario: On-device assistant
- **WHEN** an encrypted user with the on-device assistant set up for Anthropic uses the app without asking the assistant anything
- **THEN** the browser sends no request to Anthropic

### Requirement: Optional demo mode
The server SHALL accept an optional `OPENTODO_DEMO` variable, off when unset. `true` SHALL turn the instance into a public demo (OpenSpec `demo-mode`); an invalid value SHALL stop startup with a message naming the variable. Demo mode SHALL need no other variable and SHALL be meant for a dedicated data directory.

#### Scenario: Unset
- **WHEN** the server starts without `OPENTODO_DEMO`
- **THEN** it behaves exactly as before and the owner setup screen appears on an empty data directory

#### Scenario: Invalid value
- **WHEN** `OPENTODO_DEMO=sometimes` is set
- **THEN** the process exits non-zero with a message naming `OPENTODO_DEMO`

### Requirement: Rolling updates
A new server process SHALL start and serve on a data directory that an older process still serves, so orchestrators can replace a container without downtime. Background jobs (reminder push, webhook deliveries, backups, email polling, Trash retention, audit pruning, demo reset) SHALL run in only one process at a time and SHALL move to the new process when the old one stops. Maintenance commands SHALL still refuse while any server runs.

#### Scenario: Coolify rolling update
- **WHEN** a new container starts on the volume while the old one still runs
- **THEN** the new one passes its health check and serves requests, the old one keeps running the background jobs until it stops, and the new one then takes them over

#### Scenario: Restore while serving
- **WHEN** `opentodo restore` runs while any server process uses the data directory
- **THEN** it refuses and asks to stop the server first

#### Scenario: Leader crashes
- **WHEN** the process running the background jobs is killed
- **THEN** another running process starts them within a few seconds

### Requirement: Coolify one-click service template
The repository SHALL include a Coolify one-click service template, with an upstream-ready copy, that follows Coolify's template conventions: the `stable` image, domain on port 8080 passed as `OPENTODO_BASE_URL` unless the operator sets one, a named volume on `/data`, a `/opentodo healthcheck` health check, no required variable, and the useful optional `OPENTODO_*` variables referenced with defaults so Coolify's environment tab reaches the container.

#### Scenario: Fresh deploy creates the owner on first visit
- **WHEN** an operator deploys the template in Coolify with a domain and sets no variable
- **THEN** the container becomes healthy, the app answers on the domain over https, and the first visitor gets the owner setup screen, while later visitors cannot register because sign-up is closed

#### Scenario: Domain assigned, passkeys and cookies work
- **WHEN** the service's domain is `https://todo.example.com`
- **THEN** the server runs with `OPENTODO_BASE_URL=https://todo.example.com`, sets `Secure` session cookies, accepts same-origin writes from that host, and offers passkeys for that host

#### Scenario: Operator overrides the URL
- **WHEN** the service has two domains and the operator sets `OPENTODO_BASE_URL` to the second one in the environment tab
- **THEN** the server uses the operator's value instead of the first domain Coolify generated

#### Scenario: Upgrade by changing the tag
- **WHEN** a new release is published, which moves the `stable` tag the template names, and the operator clicks Deploy
- **THEN** Coolify pulls the new image without any change to the compose file, the new server applies its migrations to the existing volume on start, and all accounts, tasks and settings are still present

#### Scenario: Behind Cloudflare's proxy
- **WHEN** the domain is proxied through Cloudflare and the operator sets `OPENTODO_TRUSTED_PROXIES=cloudflare` in the environment tab
- **THEN** the variable reaches the container, and rate limits and the audit log use the visitor's address from `CF-Connecting-IP` instead of a Cloudflare edge address

#### Scenario: Data survives redeploys
- **WHEN** the service is redeployed or restarted
- **THEN** the same `/data` volume is mounted and no data is lost

### Requirement: Template conformance check
An automated check run by `make check` SHALL fail when any platform template breaks its platform's conventions or the shared deployment facts, when its image does not follow its platform's image policy (by default `ghcr.io/opentodoapp/opentodo:stable`), when it names an `OPENTODO_*` variable the server does not read, when an upstream copy differs from its template, or when the release job no longer publishes the `stable` tag.

#### Scenario: Template drifts from the release or the server
- **WHEN** a template's image breaks its platform's image policy, the health check or the `/data` volume is missing, a `build:` key appears, or it names an `OPENTODO_*` variable the server does not read
- **THEN** `make check` fails and names the problem

#### Scenario: A release bumps every template
- **WHEN** a release is prepared, templates with the `stable` policy name `stable`, and the pinned templates name the new version
- **THEN** `make check` passes, and the release reaches the `stable` templates through the tag and the pinned ones through their store's update

#### Scenario: The release stops publishing stable
- **WHEN** the `stable` tag is removed from the image job's tags in the CI workflow
- **THEN** `make check` fails and says the templates name a tag that is no longer published

### Requirement: Build version from source
An image built from source without an explicit version SHALL report a version that identifies the commit whenever the build receives Coolify's `SOURCE_COMMIT` build argument, and SHALL report `dev` otherwise. Release builds SHALL keep reporting the release version.

#### Scenario: Coolify build with the source commit available
- **WHEN** Coolify builds the Dockerfile with `SOURCE_COMMIT=0123456789abcdef` and no `VERSION`
- **THEN** `opentodo version`, and `/healthz` asked with an API token, report `dev+0123456`

#### Scenario: Release build
- **WHEN** the image is built with `VERSION=0.2.1`
- **THEN** it reports `0.2.1` whatever `SOURCE_COMMIT` is

### Requirement: Lenient trusted proxies
`OPENTODO_TRUSTED_PROXIES` SHALL accept entries separated by commas or whitespace, each `cloudflare` or `private` (any case), an IP or a CIDR. `private` SHALL stand for the default trusted ranges; `cloudflare` SHALL stand for Cloudflare's published edge ranges plus the default ranges. Invalid entries SHALL NOT stop startup or fail the health check: the server SHALL ignore them, apply the valid ones and log one error naming them, what is accepted and what applies, hinting `cloudflare` or `private` for a near miss. Ignoring SHALL never widen trust; with no valid entry it SHALL behave as unset.

#### Scenario: Typo in the keyword
- **WHEN** the server starts with `OPENTODO_TRUSTED_PROXIES=cloudflar`
- **THEN** it starts and passes its health check, logs an error naming `cloudflar` with a "did you mean cloudflare?" hint, and attributes requests exactly as with the variable unset

#### Scenario: Mixed valid and invalid entries
- **WHEN** the value is `nope, 192.0.2.0/24`
- **THEN** hops in `192.0.2.0/24` are skipped as trusted proxies and `nope` is ignored and logged

#### Scenario: Separators and case
- **WHEN** the value is `CloudFlare 192.0.2.1` with a space instead of a comma
- **THEN** both entries apply and nothing is logged

### Requirement: Owner sees configuration warnings
`GET /api/v1/me` SHALL carry a `config_warnings` array (variable, message, ignored values) for the owner's session only, empty without warnings. Admins, members and API tokens SHALL never receive it. The app SHALL show each warning to the owner at the top of the Settings overview and Settings → Administration, naming the ignored value and the fix. The data is server configuration, not synced; offline the notice is absent.

#### Scenario: Owner sees the typo
- **WHEN** an entry of `OPENTODO_TRUSTED_PROXIES` was ignored and the owner opens Settings
- **THEN** a notice names `OPENTODO_TRUSTED_PROXIES`, the ignored value and that the value must be corrected and the server restarted

#### Scenario: Others never see it
- **WHEN** an admin or member session, or any API token including the owner's, requests `GET /api/v1/me`
- **THEN** the response has no `config_warnings` and the app shows no notice

#### Scenario: Unauthenticated request
- **WHEN** `GET /api/v1/me` is requested without a session or token
- **THEN** the server answers 401 and reveals no warning

### Requirement: Protected first deploy on Coolify
The Coolify one-click template SHALL pass a Coolify-generated secret as `OPENTODO_SETUP_TOKEN`, so a freshly deployed public instance cannot be claimed by a visitor who does not have access to the Coolify project. Deployments that do not set the variable SHALL keep the first-visit owner setup.

#### Scenario: One-click deploy
- **WHEN** an operator deploys the template and a stranger opens the URL before the operator
- **THEN** the stranger sees the setup screen asking for a setup token and cannot create the owner

#### Scenario: Plain Docker
- **WHEN** the image runs without `OPENTODO_SETUP_TOKEN`
- **THEN** the first visitor creates the owner, as before

### Requirement: Host mode is optional
Host mode SHALL be enabled only by optional configuration (`OPENTODO_HOST_URL`, with its operator token). A server started without it SHALL behave as a single-tenant self-hosted server, with no host-mode routes and no operator listener, and no new variable SHALL become mandatory for it. Host mode SHALL refuse a data directory that holds a self-hosted server's database and SHALL NOT be combined with a demo instance.

#### Scenario: Plain container start
- **WHEN** the container starts with only a data volume, as documented today
- **THEN** it serves one tenant from that volume, with no host-mode routes and no operator interface

#### Scenario: Host mode without its token
- **WHEN** `OPENTODO_HOST_URL` is set without an operator token of the required length
- **THEN** the server refuses to start and names the missing variable

### Requirement: Shared deployment facts
The repository SHALL keep the facts every platform template must agree on in one file: image, container port, data directory, health check, and a catalogue of the optional `OPENTODO_*` variables a template may offer, each with its default and description, marking the ones every template must offer.

#### Scenario: A template drifts from the facts
- **WHEN** a platform template names another port, mounts something other than the data directory, offers a variable missing from the catalogue, or gives a catalogued variable a different default
- **THEN** `make check` fails and names the template and the problem

#### Scenario: A platform without a check
- **WHEN** a folder for a new platform is added under `deploy/` without its checker
- **THEN** `make check` fails and names the folder

### Requirement: Unraid Community Applications template
The repository SHALL include an Unraid Community Applications template, published to a separate template repository from an identical checked copy, for the `stable` image, with the web port 8080, an appdata path on `/data`, the Web UI link, icon and overview, and the essential optional variables with descriptions. No variable SHALL be required.

#### Scenario: Install from the template
- **WHEN** an Unraid user adds the container from the template and changes nothing
- **THEN** the container starts healthy, the Web UI link opens the app on the host's address, the first visitor creates the owner, and tasks added there are saved on the server

#### Scenario: Data survives an update
- **WHEN** a new release is published and the user applies the update Unraid offers
- **THEN** the same appdata path is mounted, migrations run on start, and all accounts and tasks are still present

### Requirement: Stable image tag
Every release that is not a pre-release SHALL also publish the image as `ghcr.io/opentodoapp/opentodo:stable`, pointing at the same image as its version tags. Pre-releases SHALL NOT move `stable`. A manual workflow SHALL point `stable` at an already published version without rebuilding it.

#### Scenario: A release moves stable
- **WHEN** the tag `v0.7.0` is pushed and the release job succeeds
- **THEN** `stable`, `0.7` and `0.7.0` resolve to the same image digest

#### Scenario: A release candidate does not
- **WHEN** the tag `v0.8.0-rc.1` is pushed
- **THEN** `stable` still resolves to the previous release

#### Scenario: Roll back
- **WHEN** the maintainer runs the promote workflow with version `0.7.0` after `0.7.1` was released
- **THEN** `stable` resolves to the `0.7.0` image and no image is rebuilt

#### Scenario: Releases before the move are promoted to the new name
- **WHEN** the manual workflow points `stable` at `0.14.2`, which was published only as `ghcr.io/pixari/opentodo:0.14.2`
- **THEN** it first copies that release to `ghcr.io/opentodoapp/opentodo:0.14.2` with the same digest and its signatures, then moves `stable` under both names

### Requirement: Platform catalog templates
The repository SHALL include a template, in the platform's own format, for CasaOS, Umbrel, TrueNAS Community Edition, Runtipi, Dokploy, Easypanel, Portainer and Cosmos Cloud, each in `deploy/<platform>/` with a checker, a guide in `docs/self-hosting/` and, where a store repository receives it, an `upstream/` copy laid out as that repository expects. Each SHALL run the image with the shared deployment facts, closed sign-up and no required setting.

#### Scenario: Install from the platform's catalog
- **WHEN** a user installs OpenTodo from the template on its platform and opens it
- **THEN** the container becomes healthy and the first visitor gets the owner setup screen, while later visitors cannot register

#### Scenario: Data survives an update
- **WHEN** the app is updated or restarted through the platform
- **THEN** the same data folder is mounted and every account and task is still there

#### Scenario: Upstream copy drifts
- **WHEN** a file under `deploy/<platform>/upstream/` differs from the template it copies
- **THEN** `make check` fails and names the file

### Requirement: Image policy per platform
Each platform checker SHALL declare an image policy: `stable` (the image `ghcr.io/opentodoapp/opentodo:stable`), `release` (the latest release in `CHANGELOG.md`) or `release-digest` (that release plus a `sha256` index digest). Templates SHALL use `stable` unless the platform's store rejects moving tags or offers updates only when a version changes.

#### Scenario: A release bumps the pinned templates
- **WHEN** a release is prepared and a template with the `release` or `release-digest` policy still names the previous version
- **THEN** `make check` fails and names that template, while templates with the `stable` policy need no change

#### Scenario: Digest refreshed after the release
- **WHEN** the release image is published and the maintainer runs `node scripts/deploy/pin.mjs`
- **THEN** every pinned digest under `deploy/` is replaced by the registry's multi-arch index digest for that version, and `--check` reports any that still differ

#### Scenario: A digest pinned before the move
- **WHEN** a `release-digest` template pins a release up to the last one published before the move (`0.14.2`)
- **THEN** the check requires the legacy name `ghcr.io/pixari/opentodo` for it, and after the next release it requires `ghcr.io/opentodoapp/opentodo`, which `scripts/deploy/pin.mjs` writes with the new digest

### Requirement: Client address from trusted proxies only
The server SHALL believe `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto` and `CF-Connecting-IP` only from a trusted proxy peer: loopback, private and link-local networks when `OPENTODO_TRUSTED_PROXIES` is unset, otherwise the configured list. From any other peer, the peer is the client. From a trusted peer, the client SHALL be the nearest untrusted `X-Forwarded-For` hop read from the right (or `CF-Connecting-IP` at a trusted Cloudflare edge hop); when every hop is trusted, the client SHALL be the last `X-Forwarded-For` entry, the one the nearest proxy appended, never an earlier entry the client could write. Every limit and the audit log use it. The first request from a trusted peer other than loopback that carries no `X-Forwarded-For` SHALL log one warning per process saying that every client behind that address shares it.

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

### Requirement: Warning for a list without a local proxy
When the valid entries of `OPENTODO_TRUSTED_PROXIES` name no loopback, private or link-local address, the server SHALL start normally, log one error line and add an owner configuration warning saying that a reverse proxy on the machine or a container network is no longer trusted and that `private` keeps it trusted.

#### Scenario: Public proxy only
- **WHEN** the value is `203.0.113.10`
- **THEN** the owner sees a warning for `OPENTODO_TRUSTED_PROXIES` that suggests adding `private`

#### Scenario: Keywords keep the default
- **WHEN** the value is `cloudflare` or `private, 203.0.113.10`
- **THEN** no such warning is shown

### Requirement: Static analysis gate
`make check` and CI SHALL run staticcheck at a version pinned in the repository over all Go packages and fail on any finding. Exclusions, if ever needed, SHALL be listed with a reason in a checked-in configuration file.

#### Scenario: Unchecked response in a test
- **WHEN** a test assigns an HTTP response and never reads it
- **THEN** `make staticcheck` fails and names the file and line

#### Scenario: Same version everywhere
- **WHEN** a contributor runs `make staticcheck` and CI runs the Go job
- **THEN** both run the staticcheck version named in the Makefile

### Requirement: Server code stays navigable
The test suite SHALL fail when a function in a non-test Go file under `internal/` is longer than 150 lines, counted from its `func` line to its closing brace, or when such a file is longer than 1,100 lines. An exception SHALL be listed in the check's allow-list with the reason it stays longer, and an entry that is no longer over the limit SHALL fail the check, so the list only shrinks. Splitting code to meet the limits SHALL NOT change routes, access policies, API responses or the op format.

#### Scenario: A function grows past the limit
- **WHEN** a contributor makes a function in `internal/` longer than 150 lines without listing it
- **THEN** `go test ./internal/codesize/` fails and names the file, the function and its length

#### Scenario: A listed exception is fixed
- **WHEN** a function in the allow-list is split below the limit and its entry stays
- **THEN** the check fails and asks for the entry to be removed

#### Scenario: Routes registered in any order
- **WHEN** a literal route such as `GET /api/v1/invitations/{token}` and the generic `GET /api/v1/{collection}/{id}` are both registered
- **THEN** a request to `/api/v1/invitations/<token>` reaches the invitation handler whichever was registered first, and every route still appears in the route policy table

### Requirement: Background jobs stop before the database closes
On shutdown (SIGTERM, interrupt or a restart for a web restore) the server SHALL cancel its background jobs and wait for them to finish, for at most 20 seconds, before it closes the database. A job that was sending something when shutdown began SHALL record the outcome of that send, so it is not repeated after the next start. When the wait times out the server SHALL log it and close anyway.

#### Scenario: Backup running at shutdown
- **WHEN** the server is stopped while a backup is uploading
- **THEN** the backup is cancelled and recorded as failed before the database closes, and no "database is closed" error is logged

#### Scenario: Digest sent during shutdown
- **WHEN** a weekly digest was handed to the mail server just as shutdown began
- **THEN** it is recorded as sent, and the next start does not send it again

#### Scenario: Reminder pushed during shutdown
- **WHEN** a reminder push was accepted by the push service just as shutdown began
- **THEN** the delivery is recorded, and the reminder is not pushed again after the restart

### Requirement: Patched release toolchain
Release binaries and images SHALL be built with the Go toolchain named by the `toolchain` line in `go.mod`, which SHALL be a patch release of the `go` line's version; the Dockerfile's default Go version SHALL be the same patch. CI SHALL fail when the Go in use differs from that toolchain, and SHALL run a pinned `govulncheck` that fails when the code can reach a known vulnerability.

#### Scenario: Runner with another Go
- **WHEN** a CI job that builds or tests the server runs with a Go other than the `go.mod` toolchain
- **THEN** the job fails naming the expected toolchain

#### Scenario: Reachable vulnerability
- **WHEN** a dependency or the standard library has a published vulnerability in a function the server calls
- **THEN** the server job fails until the toolchain or dependency is updated

#### Scenario: Dockerfile drifts from go.mod
- **WHEN** the `toolchain` line is bumped without the Dockerfile's `GO_VERSION`
- **THEN** the repository checks fail

### Requirement: CI path filter covers every input
The CI path filter SHALL classify every file that is compiled into the binary or checks the deploy templates (including `skills/`, `deploy/`, `scripts/deploy*` and the root `docker-compose.yml`) as code, so changes to them run the server jobs, and its classification SHALL be covered by a table of paths and expected outputs that runs in CI. Files under `mobile/` SHALL be classified as `mobile`, so a change there runs the Android shell job, and a change to nothing else runs only that job and the repository checks.

#### Scenario: Agent skill only
- **WHEN** a pull request changes only `skills/opentodo-cli/SKILL.md`
- **THEN** the filter reports `code=true` and the Go tests run

#### Scenario: Docs only
- **WHEN** a pull request changes only files under `docs/` and the generated in-app help
- **THEN** the filter reports `code=false` and `docs=true`

#### Scenario: Android shell only
- **WHEN** a pull request changes only `mobile/android/app/src/main/AndroidManifest.xml`
- **THEN** the filter reports `mobile=true` and `code=false`, the Android job runs and the Go tests do not

### Requirement: Templates for general container platforms
The repository SHALL include a checked template and a guide for Kubernetes (a Helm chart), Podman Quadlet, CapRover, Fly.io, Render and Synology Container Manager, each in `deploy/<platform>/` with a checker that applies the shared deployment facts and the image policy of that platform. Each template SHALL run a single instance with persistent storage on `/data` writable by the user the container runs as, the health check, closed sign-up by default and no required setting.

#### Scenario: Start from the template
- **WHEN** a user deploys OpenTodo with the template for their platform and opens it
- **THEN** the container becomes healthy and the first visitor gets the owner setup screen, while later visitors cannot register

#### Scenario: Data survives a redeploy
- **WHEN** the app is redeployed, updated or restarted on the platform
- **THEN** the same `/data` storage is mounted and every account and task is still there

#### Scenario: One writer
- **WHEN** a platform could run several instances or roll a new one before stopping the old one
- **THEN** the template runs exactly one instance and replaces it by stopping the old one first, because SQLite has one writer

### Requirement: Helm chart publishing
Every release that is not a pre-release SHALL publish the Helm chart as an OCI artifact under `oci://ghcr.io/opentodoapp/charts`, and pull requests that change the chart SHALL lint it.

#### Scenario: A release publishes the chart
- **WHEN** the tag `v0.7.0` is pushed
- **THEN** a chart version for that release can be installed with `helm install` from `oci://ghcr.io/opentodoapp/charts/opentodo`

#### Scenario: A broken chart is caught
- **WHEN** a pull request changes `deploy/helm/` so that the chart no longer lints or renders
- **THEN** the pull request's checks fail

### Requirement: The log names its level
The server's startup line SHALL include the log level in effect (`log_level=debug|info|warn|error`). With `OPENTODO_LOG_LEVEL=debug` the server SHALL also log, at startup and at debug level, a line saying that debug logging adds one line per API request.

#### Scenario: Debug is visible before any request
- **WHEN** the server starts with `OPENTODO_LOG_LEVEL=debug` and no request has been made yet
- **THEN** the log has the startup line with `log_level=debug` and a `level=DEBUG` line about request logging

#### Scenario: Info stays quiet
- **WHEN** the server starts with the default level
- **THEN** the startup line shows `log_level=info` and no debug line is written

### Requirement: Forwarded host only from trusted proxies
The server SHALL honour `X-Forwarded-Host` and `X-Forwarded-Proto` only on a connection whose peer address is in `OPENTODO_TRUSTED_PROXIES`. Otherwise it SHALL use the request's `Host` and the connection's TLS state, both for links shown without a base URL (invite and reset links to copy, CalDAV address, calendar feeds, public links, MCP endpoint, OIDC redirect) and for the cookie origin check. A configured `OPENTODO_BASE_URL` always takes precedence.

#### Scenario: Untrusted peer
- **WHEN** no base URL is set and a client that is not a trusted proxy sends `X-Forwarded-Host: todo.example.com`
- **THEN** links use the request's `Host`, and an `Origin` of `https://todo.example.com` is not accepted on the strength of that header

#### Scenario: Trusted proxy
- **WHEN** no base URL is set, `OPENTODO_TRUSTED_PROXIES` contains the proxy's address, and the proxy sends `X-Forwarded-Host: todo.example.com` and `X-Forwarded-Proto: https`
- **THEN** links start with `https://todo.example.com`

### Requirement: Warning for email without a base URL
While outgoing email is enabled and `OPENTODO_BASE_URL` is unset, the owner's `config_warnings` SHALL include an entry for `OPENTODO_BASE_URL` saying that reset, verification and invitation emails are not sent until it is set. The entry SHALL disappear once a base URL is configured or email is turned off. The data is server configuration, not synced; offline the notice is absent.

#### Scenario: Owner configures SMTP on a LAN install
- **WHEN** the owner saves an SMTP configuration on a server without `OPENTODO_BASE_URL` and opens Settings
- **THEN** a configuration warning names `OPENTODO_BASE_URL` and the fix

#### Scenario: Not for others
- **WHEN** an admin, a member or an API token requests `GET /api/v1/me` on that server
- **THEN** the response carries no `config_warnings`

### Requirement: Reads do not wait for writes
The server SHALL answer pure reads (lists, records, pulls, exports) from read-only connections while a write is in progress, SHALL keep every transaction that reads then writes on the single writer, and SHALL take the write lock when a write transaction begins. A read started after a commit SHALL see it. Offline behaviour and convergence are unchanged.

#### Scenario: List during a long write
- **WHEN** a large import or purge holds the database's write transaction and a user opens a task list or syncs
- **THEN** the list and the pull answer without waiting for that write to finish

#### Scenario: Own write is visible
- **WHEN** a client saves a change and then lists the same kind of record
- **THEN** the list includes the change

#### Scenario: Two processes write
- **WHEN** a newer server process writes to the data directory while the old one is in a write transaction during a rolling update
- **THEN** the second write waits and succeeds once the first commits, and neither fails with "database is locked"

#### Scenario: Restore
- **WHEN** a confirmed restore is applied and the server opens the restored database
- **THEN** reads come from the restored database, not from connections opened on the previous file

### Requirement: Read cost bounded by the visible data
Listing records and pulling ops SHALL read only the scopes the user can see (their personal data and the shared projects they are a member of), whatever the number of other users on the server. The server SHALL refresh the database's query planner statistics at startup and at least daily. Offline behaviour and convergence are unchanged.

#### Scenario: Member of a shared project lists tasks
- **WHEN** a user who joined one shared project lists their tasks on a server with many other users
- **THEN** the query reads that user's personal rows and the project's rows only, not other users' rows

#### Scenario: First pull after joining
- **WHEN** a member's device pulls its first page from cursor 0
- **THEN** the server reads at most one page of op positions per visible scope before reading the ops, and returns every visible op exactly once in sequence order over the following pages

#### Scenario: Statistics
- **WHEN** the server starts, and once a day while it runs
- **THEN** it refreshes the planner statistics of tables whose size changed a lot, reading a bounded sample

### Requirement: One strict parser for template YAML
The template conformance check SHALL read every YAML template with one shared strict parser, and each platform's checker SHALL name the profile of the subset its files may use. Every profile SHALL refuse YAML outside the subset (anchors, aliases, tags, flow maps, duplicate keys, inconsistent indentation) with the line number.

#### Scenario: Unsupported YAML in a template
- **WHEN** a contributor adds an anchor (`&x`) or a flow map to any platform's YAML template
- **THEN** `make check` fails with "not in the supported YAML subset" and the line number

#### Scenario: A construct the platform's profile does not allow
- **WHEN** a Coolify-style compose file gains a `|` block scalar or a `- key: value` item, or the Umbrel manifest gains a `|` block scalar
- **THEN** `make check` fails and names what the file may use

#### Scenario: Same reading in every check
- **WHEN** two checkers read `'it''s'`, `"a\"b"` or a folded `>` text with a blank line
- **THEN** both read `it's`, `a"b` and a text with one newline for the blank line

#### Scenario: A checker with its own parser
- **WHEN** a platform checker defines its own YAML parsing function
- **THEN** the deploy tests fail and point to the shared parser

### Requirement: Gated and verifiable releases
CI SHALL publish the container image (including the `stable` and `latest` tags) and the GitHub release only after every other CI job of the run succeeded. A check that runs as several parallel jobs (one per browser engine, or one per shard of the visual comparison) SHALL count as succeeded only when every one of its jobs succeeded. Before publishing, CI SHALL build the image, scan it for known vulnerabilities and fail on a critical finding that has a fixed version, and start that same build the way the Coolify template does. The published image SHALL carry an SBOM and build provenance and its digest SHALL be signed keylessly with cosign; every GitHub release asset SHALL have a build provenance attestation. The self-hosting docs SHALL explain how to verify both.

#### Scenario: A gate fails on a release tag
- **WHEN** the tag `v0.7.0` is pushed and the layout, UI, docs website or template check fails
- **THEN** no image tag moves and no GitHub release is published

#### Scenario: The smoke test runs the image under test
- **WHEN** a pull request changes the server
- **THEN** CI builds the image from that commit, scans it and runs the Coolify smoke test against it, without pulling a published image

#### Scenario: Fixable critical vulnerability
- **WHEN** the built image contains a package with a critical vulnerability that has a fixed version
- **THEN** the image job fails and nothing is published

#### Scenario: Operator verifies an image
- **WHEN** an operator runs `cosign verify` on a released image with the release workflow's identity and GitHub's OIDC issuer
- **THEN** the signature verifies, and `gh attestation verify` verifies a downloaded release binary

#### Scenario: One shard of a split check fails
- **WHEN** the visual comparison runs in three shards on a push to `main` and only the second shard finds a difference
- **THEN** the run fails, no image tag moves, and the second shard's report artifact holds the diff

### Requirement: Pinned build inputs
Workflow actions SHALL be pinned to full commit SHAs with the release named in a comment; Dockerfile base images and CI job images SHALL be pinned by digest next to their tag; the OpenSpec CLI SHALL run at one exact version. Dependabot SHALL propose updates weekly for Go modules, the web app's npm packages, GitHub Actions and Docker base images. Every CI job SHALL have a timeout, and every workflow a concurrency group that cancels superseded pull request runs but never a run for the main branch or a tag.

#### Scenario: A tag is moved upstream
- **WHEN** an action's maintainer (or an attacker) points an existing release tag at other code
- **THEN** CI keeps running the pinned commit until a reviewed update changes the SHA

#### Scenario: Unpinned reference added
- **WHEN** a workflow change adds `uses: some/action@v1` or a job image without a digest
- **THEN** the repository checks fail and name the reference

#### Scenario: Superseded pull request run
- **WHEN** a second commit is pushed to a pull request while its checks run
- **THEN** the first run is cancelled, while runs for main and tags always finish

### Requirement: CI runs the local checks
CI SHALL run every part of `make check` (including the gofmt gate, the design-system lint, the translation checks, the deploy template and site bundle tests, OpenSpec validation and the repository checks), the browser end-to-end checks of two devices converging after an offline edit and of saved views, and, at least nightly, the Go tests under the race detector. The repository checks SHALL fail when `make check` gains a step that CI does not run.

#### Scenario: Unformatted Go file
- **WHEN** a pull request adds a Go file that `gofmt -l` lists
- **THEN** the checks job fails

#### Scenario: Offline edit no longer converges
- **WHEN** a change breaks syncing an edit made offline on a second device
- **THEN** the end-to-end step of the layout job fails

#### Scenario: New make check step
- **WHEN** a target is added to `make check` but neither to `make ci-checks` nor to a CI step
- **THEN** the repository checks fail and name the target

### Requirement: Home Assistant add-on
The repository SHALL include a Home Assistant add-on repository in `deploy/homeassistant/upstream/`, published as `OpenTodoApp/opentodo-homeassistant-addons`, whose add-on runs the OpenTodo binary of the latest release on Home Assistant OS and Supervised installations for amd64 and aarch64, keeps its data in the add-on's `/data`, offers the essential variables of the deployment facts as options with the catalogue's defaults and descriptions, requires none, and is opened on a published port rather than through Ingress. A checker SHALL verify the add-on against the deployment facts and the latest release.

#### Scenario: Install and open
- **WHEN** a user adds the repository URL in Home Assistant, installs the OpenTodo add-on, starts it and clicks Open Web UI
- **THEN** OpenTodo opens on port 8080 of the Home Assistant machine and the first visitor gets the owner setup screen, while later visitors cannot register

#### Scenario: Options reach OpenTodo
- **WHEN** the user sets `allow_signup`, `base_url` or `log_level` and restarts the add-on
- **THEN** OpenTodo runs with the matching `OPENTODO_*` values, and an option left empty keeps OpenTodo's default

#### Scenario: Data survives a restart and is in the backup
- **WHEN** the add-on is restarted, or a Home Assistant backup that includes it is restored
- **THEN** every account and task is still there, and the backup was taken with the add-on stopped so the database is consistent

#### Scenario: A release becomes an update
- **WHEN** OpenTodo publishes a release that is not a pre-release
- **THEN** the add-on repository publishes images for that version before its `version` changes, and Home Assistant offers the update

#### Scenario: A stale add-on fails the check
- **WHEN** `CHANGELOG.md` names a newer release than the add-on's `version` or the OpenTodo version in its `Dockerfile`, or an option is missing or has a default that differs from the catalogue
- **THEN** `make check` fails and names the problem

### Requirement: Legacy image name after the move
After the repository moved from the user `pixari` to the organization `OpenTodoApp`, CI published every image it published (its tags and a cosign signature of its digest) also as `ghcr.io/pixari/opentodo`, every Helm chart also under `oci://ghcr.io/pixari/charts`, and the manual `stable` promotion also for the legacy name, for every release up to and including 0.16.0. That window is over: CI SHALL publish images, charts and the `stable` promotion only under `ghcr.io/opentodoapp/opentodo` and `oci://ghcr.io/opentodoapp/charts`, and no release step SHALL need a credential for the legacy names. The manual `stable` promotion SHALL still copy a release published only under the legacy name (0.14.2 and earlier) to the new name first, digest and signatures unchanged. Self-hosting documentation SHALL state the new name and the last release the legacy name received. The move changes no data, route or configuration, so offline behaviour and convergence are unaffected.

#### Scenario: A release in the transition window
- **WHEN** the tag `v0.15.0` was released
- **THEN** `ghcr.io/opentodoapp/opentodo:0.15.0` and `ghcr.io/pixari/opentodo:0.15.0` name the same digest, both signed

#### Scenario: After the window
- **WHEN** a release after 0.16.0 is tagged
- **THEN** only `ghcr.io/opentodoapp/opentodo` gets it, and `ghcr.io/pixari/opentodo:stable` stays on the last release it received

#### Scenario: The legacy push is refused
- **WHEN** the packages under `ghcr.io/pixari` refuse every push, or the repository has no credential for them
- **THEN** a release, the Helm publish and `Promote stable` run as before: none of them pushes to the legacy names or warns about them

#### Scenario: Promoting a release from before the move
- **WHEN** `Promote stable` runs for 0.14.2, which exists only under `ghcr.io/pixari/opentodo`
- **THEN** it is first copied to `ghcr.io/opentodoapp/opentodo:0.14.2` with the same digest and its signatures, then `stable` points at it

### Requirement: Background jobs run when their work is due
The process that runs the background jobs SHALL start each job when its work is due instead of on a fixed timer, and SHALL wake a job at once when the server queues work for it. Each job SHALL run at most once at a time and independently of the others, so a long backup never delays a delivery. A job that is still due right after it ran SHALL wait a retry pause before it runs again. A job SHALL be asked again for its next due time at least every 30 seconds, and within about 2 seconds after another server process on the same data directory wrote to the database. Upkeep without a deadline (database statistics, delivery log size limits, the rule run log, orphaned secrets) SHALL run at most hourly and only after something changed. No job SHALL start later than the fixed timers it replaces would have started it:
- webhook and notification channel deliveries: queued ones at once, retries at their scheduled time;
- reminder pushes: at the firing time;
- weekly digests: at the chosen hour;
- automation rule events: at once; time triggers: at the minute of the occurrence;
- calendar subscription fetches, calendar sync cycles and issue connection polls: at their next due time;
- scheduled backups: at the scheduled time, a run missed while stopped at startup.

#### Scenario: Webhook queued while idle
- **WHEN** a task change queues a webhook delivery while the jobs runner is sleeping
- **THEN** the delivery is sent without waiting for any poll interval

#### Scenario: Reminder at its firing time
- **WHEN** a reminder fires at 09:00:00 and its device subscribed to push
- **THEN** the push is sent at 09:00:00 (within a second), not on the next 30-second tick

#### Scenario: Failing delivery does not spin
- **WHEN** a reminder push fails with a transient error and the reminder stays due
- **THEN** the reminder job waits 30 seconds before it tries again, also when other work wakes it

#### Scenario: Idle server
- **WHEN** a self-hosted server has no queued deliveries, no due reminders and no other due work for an hour
- **THEN** it runs no job during that hour except checking when work is next due and noticing other processes' writes

#### Scenario: Long backup
- **WHEN** a scheduled backup uploads for ten minutes and a webhook delivery is queued meanwhile
- **THEN** the delivery is sent at once

#### Scenario: Write served by the other process during a rolling update
- **WHEN** during a rolling update the process that does not run the jobs saves a task change that queues a webhook delivery
- **THEN** the process that runs the jobs sends it within a few seconds, exactly once, and the other process sends nothing

### Requirement: An unwritable data directory is explained
When the server cannot create its data directory or a file in it because of permissions, it SHALL stop with a message that names the directory, the numeric user and group the process runs as, and a command that gives the folder to that user (`chown -R <uid>:<gid> <host folder>`), with a link to the guide. It SHALL not start serving.

#### Scenario: Host folder owned by root
- **WHEN** the container starts with `/data` bound to a host folder owned by root
- **THEN** it stops, and its log says that `/data` is not writable for user 65532 (group 65532) and shows `chown -R 65532:65532` with the folder mounted at `/data` and the guide's address

#### Scenario: Writable directory
- **WHEN** the data directory is writable
- **THEN** the server starts as before and logs nothing about permissions

### Requirement: CI tests the built app offline
CI SHALL run the tests of the built web app (the precache and deny list of the service worker, the web app manifest, and the absence of workbench code in the build) after the build, and a missing build SHALL fail them rather than skip them. CI SHALL also start the built server on a fresh data directory and check in a browser that, once the service worker controls the page, a reload with the network off opens the app with the tasks stored on the device, that a request to `/api/*` is never answered from a cache, and that a task added offline reaches the server after the network returns.

#### Scenario: The service worker caches the API
- **WHEN** a change lets the service worker answer `/api/v1/tasks` from a cache
- **THEN** the offline start check fails naming the API request

#### Scenario: The app does not open offline
- **WHEN** a change drops the app's start page from the precache
- **THEN** the reload with the network off shows no app and the offline start check fails

#### Scenario: The build is missing
- **WHEN** the built-app tests run in CI without `internal/web/dist`
- **THEN** they fail instead of being skipped

### Requirement: Tiered CI
CI SHALL run in tiers. The path tier SHALL run the repository checks and, when a change touches code, the web, server and image checks and one server binary; the browser layout and end-to-end checks in one engine at every width when it changes the web app, the server or their scripts; the workbench accessibility and visual checks and the accessibility gate on real screens when it changes the web app's sources or the workbench; the Android, iOS, extension and skill jobs only when their own files change; and a change to the docs alone SHALL run the repository checks and the docs website check, and outside pull requests the site bundle. A change to the CI workflow or its path filter SHALL turn on every job of the path tier (on a pull request or a push to the default branch, every job of their fast tier; the queue runs the rest). The merge queue SHALL run the whole path tier for what the queued change adds, and its result SHALL be the check that lets a change reach the default branch. A pull request, draft or not, SHALL run the path tier without the browser layout and end-to-end, workbench accessibility, real-screen accessibility, Android, iOS, binary and site bundle jobs, which the merge queue runs before the change lands; a pull request that changes the web app's sources or the workbench SHALL run the workbench visual check on the stories whose files import, directly or through others, a file it changes, on every story when it changes what all of them share (the styles, the workbench, its checks or a dependency), and SHALL fail when a story differs from its baseline; every other run of the visual check SHALL compare every story. The static checks of the Go code SHALL run beside the server tests, and only when the change touches Go or how it is built. A push to the default branch SHALL run the path tier for what it changed since the commit before, without the browser layout and end-to-end, workbench, real-screen accessibility, Android and iOS jobs, which the merge queue ran on the same tree; the image, its publishing and the CI result SHALL still run on it. A run by hand with a base SHALL run the jobs of the path tier that a pull request leaves out, and SHALL NOT report under the name of the required check unless it was asked to run the whole path tier. A change that only adds or changes visual baselines SHALL run, of the code jobs, only the workbench checks, and in a run by hand one that only removes them none. A release tag, the scheduled runs of the default branch, several a day, and a run by hand without a base SHALL run every job and every engine, width, language and platform, except tests that passed on the same files ("Tests are not repeated on the same files"), and a release SHALL publish only after all of them succeeded; a job skipped by a tier SHALL never be the reason a pull request or a queued change fails. The CI result SHALL fail when any other job it waits for ended in anything but success, also when GitHub never gave it a runner.

#### Scenario: A server-only pull request
- **WHEN** a pull request changes only `internal/sync`
- **THEN** CI on the pull request runs the checks, web, server and image, and skips the binary, layout and end-to-end, workbench, accessibility, Android, iOS, extension and skill jobs

#### Scenario: The queue runs the heavy jobs
- **WHEN** that pull request enters the merge queue
- **THEN** the queue's run also runs the single Chromium layout and end-to-end job and the linux/amd64 binary, and the change reaches the default branch only if every job of that run passed

#### Scenario: A pull request changes how a story looks
- **WHEN** a pull request changes `web/src` so that a workbench screenshot differs, and does not carry the new baseline
- **THEN** the visual check on the pull request fails, its CI result fails, and the failed run carries the report with the new screenshots

#### Scenario: A failure only the queue finds
- **WHEN** a pull request changes `web/src` so that a workbench story has a serious accessibility violation, and enters the merge queue
- **THEN** the queue's workbench accessibility check fails and the change does not reach the default branch

#### Scenario: The push after a queue merge
- **WHEN** a change that touches `web/src` lands on the default branch through the merge queue
- **THEN** the push run runs the checks, image and one binary, and the web and server tests unless they passed on the same files, publishes the image when they pass, reports the CI result, and skips the layout, workbench, accessibility and phone jobs the queue already ran

#### Scenario: A docs-only pull request
- **WHEN** a pull request changes only files under `docs/`
- **THEN** CI runs the repository checks (including the docs check) and the docs website check, and nothing else

#### Scenario: The push runs everything
- **WHEN** a release tag is pushed on files no full run tested
- **THEN** the run runs every layout leg (Chromium and WebKit at each width, German and French), all six binaries and the workbench checks, and the image is published only if every one of them passed

#### Scenario: The heavy jobs before merging
- **WHEN** someone starts CI by hand on a branch with `base: main` while its pull request's tests fail
- **THEN** the run runs the layout, end-to-end, accessibility, binary and phone jobs the change needs and none the pull request already runs, and the pull request's CI result stays failed

#### Scenario: Baselines leave the default branch
- **WHEN** the baselines workflow opens its pull request, which only removes baselines, and starts CI for it
- **THEN** that run runs the repository checks and reports the CI result, and builds and tests nothing else

#### Scenario: A pull request that changes one screen
- **WHEN** a pull request changes only a component that three stories show
- **THEN** the visual check compares those three stories on one runner, and the nightly run compares every story

#### Scenario: A pull request that changes the styles
- **WHEN** a pull request changes `web/src/index.css`
- **THEN** the visual check compares every story

#### Scenario: A job never gets a runner
- **WHEN** GitHub gives up finding a runner for the iOS job, and every other job of the run passes
- **THEN** the CI result fails

### Requirement: Nightly failures are reported
The nightly checks SHALL report their result on the default branch as a GitHub issue labelled `ci-nightly`: a failed or timed-out nightly job SHALL open that issue, or comment on it when it is already open, naming the run and the failed jobs; a night on which every job passes SHALL close it. A first attempt whose only unsuccessful jobs never got a runner (GitHub gave them no hosted runner, so no step ran) SHALL NOT be reported; it SHALL be re-run once, failed and cancelled jobs only, and the re-run's result SHALL be reported as above. A job that failed on a runner SHALL never be re-run automatically, and a second attempt SHALL never be retried. The report and the retry SHALL use only the workflow's own token.

#### Scenario: A nightly job fails
- **WHEN** the race detector finds a data race in the nightly run and no `ci-nightly` issue is open
- **THEN** an issue labelled `ci-nightly` is opened with a link to the run and the failed job

#### Scenario: Still failing the next night
- **WHEN** the nightly run fails again while the `ci-nightly` issue is open
- **THEN** a comment with the new run link is added to that issue and no second issue is opened

#### Scenario: Green again
- **WHEN** every nightly job passes while the `ci-nightly` issue is open
- **THEN** the issue is closed with a link to the green run

#### Scenario: No runner for a job
- **WHEN** the iOS build of the first attempt is cancelled because GitHub never gave it a macOS runner and every other job passed
- **THEN** no issue is opened or commented on, the run's cancelled jobs are re-run once, and the second attempt's alert opens, comments on or closes the issue by its own result

#### Scenario: A real failure next to a missing runner
- **WHEN** the race detector fails and the iOS build never got a runner in the same first attempt
- **THEN** the issue is opened or commented on at once and the run is not re-run

### Requirement: The sync client is tested against the server
CI SHALL run the web app's sync client code, unmocked, against the server binary built in the same run, with several simulated devices that each have their own local database and session. The tests SHALL cover at least convergence of two devices of one account, offline edits on two devices converging on the later edit on every device and the server, a device clock far ahead being refused and corrected without losing the change, a refused edit of a viewer being reported and undone on the device, and a device's offline queue reaching the server after reconnecting.

#### Scenario: The server changes a refusal reason
- **WHEN** a change renames the `clock_skew` refusal on the server without changing the client
- **THEN** the contract test of a fast device clock fails in CI

#### Scenario: The client stops undoing refused edits
- **WHEN** a change keeps a viewer's refused edit on the device
- **THEN** the contract test of the viewer fails because the device still shows the refused value

#### Scenario: Unit tests stay offline
- **WHEN** a contributor runs `npm test` without a server binary
- **THEN** the contract tests are not run, and `npm run test:contract` names the missing binary

### Requirement: Release candidates

`make release-prepare` SHALL accept a release candidate version `x.y.z-rc.N` (N from 1) as well as `x.y.z`. For a candidate, it SHALL add a `## [x.y.z-rc.N] - <date>` section under `## [Unreleased]` in `CHANGELOG.md`, with the changelog fragments as its entries, and a compare link from the latest release. It SHALL keep the fragments and SHALL change no other file: no deploy template, self-hosting doc, store field, Helm chart, web app version or `upstream/` copy moves to a candidate. The final `x.y.z` SHALL replace the sections and links of its candidates with one section built from the fragments, which it deletes. A candidate whose number is not higher than the last open candidate of the same release SHALL be refused. While a newer release has open candidates, any other release or candidate SHALL be refused. Both refusals SHALL happen before any file is written.

The release gates SHALL run for `x.y.z`. For a candidate, a value of the release's reference-device record, when it has one, over budget without an issue SHALL be reported as a warning that names it. A missing reference-device record SHALL be neither a warning nor a refusal until real devices are measured (owner decision 2026-11-07, issue #990). For any release, candidate or not, pending screen-reader passes (NVDA, VoiceOver, TalkBack) on core screens SHALL NOT refuse it and SHALL be reported as one warning naming how many are pending, their screens and the audit file (owner decision 2026-11-07, issue #9). Every other gate SHALL refuse a candidate as it refuses the release: the upgrade fixture, the screenshots, the security review rule, the migration matrix dates, the audit's age, and the keyboard and zoom passes. For `x.y.z` every other gate SHALL be strict. A candidate tag SHALL NOT publish the Helm chart, the Claude plugin or the Obsidian plugin, and SHALL NOT be submitted to Google Play. Release preparation creates no ops, so offline behaviour and convergence are unaffected.

#### Scenario: Preparing the first candidate

- **WHEN** the latest release is 0.23.0, the 1.0 upgrade fixture exists, and a maintainer runs `make release-prepare VERSION=1.0.0-rc.1` with two changelog fragments
- **THEN** only `CHANGELOG.md` changes: a `## [1.0.0-rc.1]` section with both entries and a `[1.0.0-rc.1]` link comparing `v0.23.0...v1.0.0-rc.1`, while `[Unreleased]` still compares from `v0.23.0` and both fragments remain

#### Scenario: Owner-dependent gates warn on a candidate

- **WHEN** `1.0.0-rc.1` is prepared without `docs/performance/results-1.0.0.md` and with screen-reader passes pending in the accessibility audit
- **THEN** preparation succeeds and prints one warning, naming how many screen-reader passes are pending, their screens and the audit file, and none about the missing record

#### Scenario: An over-budget device record warns on a candidate

- **WHEN** `1.0.0-rc.1` is prepared with a `docs/performance/results-1.0.0.md` whose Android cold start is over budget and links no issue
- **THEN** preparation succeeds and prints a warning naming the record and the value, and `1.0.0` itself would be refused until the value is fixed or links an issue

#### Scenario: Other gates stay strict on a candidate

- **WHEN** `1.0.0-rc.1` is prepared without the `upgrade/1.0` fixture, or with a keyboard pass pending
- **THEN** preparation fails as it would for 1.0.0 and writes nothing

#### Scenario: The release after its candidates

- **WHEN** `1.0.0` is prepared after `1.0.0-rc.1` and `1.0.0-rc.2`, with the screen-reader passes still pending
- **THEN** preparation prints the one screen-reader warning, `CHANGELOG.md` has one `## [1.0.0]` section with every fragment, no candidate section or link remains, and the fragments are deleted

#### Scenario: Another release while candidates are open

- **WHEN** `1.0.0-rc.1` is in `CHANGELOG.md` and a maintainer prepares `0.23.1` or `1.1.0-rc.1`
- **THEN** preparation fails, naming the open candidates of 1.0.0

#### Scenario: A candidate tag publishes to no store or plugin directory

- **WHEN** the tag `v1.0.0-rc.1` is pushed and the release job succeeds
- **THEN** the GitHub release is a pre-release with the candidate's section as its notes, and the Helm chart, Google Play, Claude plugin and Obsidian plugin jobs do not run

### Requirement: A pull request waits for few runners
On a pull request, the web app SHALL be built inside the server job, the only job of a pull request that needs it, instead of in a job of its own, so a pull request's longest chain is changed paths → server. Everywhere else the web app SHALL be built once in its own job and shared with the jobs that read its output (the image builds its own in its Dockerfile), and that job SHALL run whenever one of them does. Both SHALL run the same build, bundle budget and tests of the built app.

#### Scenario: A code pull request
- **WHEN** a pull request changes `web/src`
- **THEN** CI on the pull request runs no web build job, the server job builds the web app, checks the bundle budget and tests the built app before its Go steps, and a failure there fails the server job

#### Scenario: The queue shares one build
- **WHEN** that pull request enters the merge queue
- **THEN** the web build job runs once, and the server, layout, accessibility and binary jobs use its output

#### Scenario: Only a check's script changes
- **WHEN** CI runs the heavy jobs for a branch that changes only `scripts/ux-audit/measure.mjs`
- **THEN** the web build job runs, and the layout and accessibility jobs run on its output instead of being skipped with it

### Requirement: Release trust gates
CI SHALL analyse the workflows statically on every pull request and fail on a high finding. The jobs that read signing keys SHALL first check that the tag's commit is on `main` and stop otherwise. On release tags, builds SHALL use no dependency or image cache, and the shipped web app SHALL be installed without package install scripts. The repository checks SHALL list, per workflow, the secrets, environments and write permissions it may hold and fail on any difference, SHALL refuse `pull_request_target`, and SHALL fail when the signed web app's `refuse` switch goes from `true` back to `false`. CI SHALL fail on a known high or critical vulnerability in a shipped npm package, on a shipped npm package whose licence is not on the AGPL-3.0-compatible list, and on a new package with an install script.

#### Scenario: Tag on an unmerged commit
- **WHEN** a `v*` tag points at a commit that is not on `main`
- **THEN** `web-sign` and `android-sign` fail before reading a key, and nothing is published

#### Scenario: A workflow gains a secret
- **WHEN** a pull request adds `secrets.NEW_TOKEN` to a workflow without adding it to the trust list
- **THEN** the repository checks fail and name the workflow

#### Scenario: Release without caches
- **WHEN** the tag `v1.28.0` is pushed
- **THEN** every setup step and the image build run without a cache written by another run

#### Scenario: Vulnerable shipped package
- **WHEN** a pull request adds a runtime npm package with a known high vulnerability
- **THEN** the `checks` job fails

### Requirement: Copy before an upgrade
When a numbered migration is pending on an existing database, the server SHALL first write a consistent copy of it in the data directory, named `opentodo.db.pre-upgrade-<schema>-<timestamp>` and readable only by the server's user, and SHALL migrate only once the copy is complete. When the copy cannot be made, it SHALL change nothing and stop with a message naming the cause. It SHALL keep the newest copy of at most two schema versions, one of them the version being upgraded. `OPENTODO_UPGRADE_COPY=off` SHALL migrate without a copy. Devices are not affected: they work offline during the upgrade and sync afterwards from where they were.

#### Scenario: Upgrade with a migration
- **WHEN** a version with a pending migration starts on an older database
- **THEN** a copy with the older schema and all its data exists beside the upgraded database

#### Scenario: Nothing to migrate
- **WHEN** the server starts on a new database, or on one that is already at its schema
- **THEN** no copy is made

#### Scenario: Not enough space
- **WHEN** the disk cannot hold the copy
- **THEN** the server exits non-zero naming the space needed, no migration ran, and the previous version still starts

#### Scenario: Upgrade that keeps failing
- **WHEN** a migration fails after others were applied and the server is restarted again and again
- **THEN** the copy made before the first of them is still there

#### Scenario: Two processes at once
- **WHEN** two processes of the new version start on the same data directory
- **THEN** one copies and migrates while the other waits, and both serve

### Requirement: A newer database is refused
The server and its maintenance commands SHALL refuse to open a database whose schema is newer than they know, without changing it, with a message naming both schemas and, when a usable upgrade copy exists, the command that restores it. A process already serving when a newer version migrates the database SHALL keep serving (requirement "Rolling updates").

#### Scenario: Going back without restoring
- **WHEN** an older version starts on a database a newer version upgraded
- **THEN** it exits non-zero and its message contains `opentodo restore` with the path of the copy

### Requirement: Server packages
Every release SHALL attach the server as a `.deb` and an `.rpm` package named `opentodo`, for amd64 and arm64, holding that release's own binary, and a release missing one SHALL fail before it is published. A final release SHALL also publish the server to the project's Homebrew tap as `opentodo`, checked against the release's `SHA256SUMS`; a release candidate SHALL NOT.

A Linux package SHALL install a systemd service that runs as its own unprivileged user, can write only to `/var/lib/opentodo`, and listens on the loopback address until the administrator sets another. Its settings file SHALL be readable by root only and SHALL survive upgrades unchanged. Upgrading SHALL restart the service only if it was meant to run. Removing or purging a package SHALL stop the service and SHALL NOT delete the data. Devices that are offline during an upgrade SHALL sync afterwards from where they were, as with any restart.

Before a release publishes the packages, a check SHALL install, upgrade from the latest release, remove and reinstall both formats under a running systemd.

#### Scenario: Install on Debian
- **WHEN** an administrator installs the `.deb` on a machine that never had OpenTodo
- **THEN** the service runs as the user `opentodo`, starts at boot, and answers on `127.0.0.1:8080` and on no other address

#### Scenario: Install on Fedora
- **WHEN** an administrator installs the `.rpm`
- **THEN** the service is installed and not started, and the installer prints the command that starts it

#### Scenario: Upgrade
- **WHEN** a newer package is installed while the service runs with changed settings
- **THEN** the new version runs with the same settings and the owner signs in to the same data

#### Scenario: Upgrade of a stopped service
- **WHEN** a newer package is installed while the service is stopped
- **THEN** the service stays stopped

#### Scenario: Removal
- **WHEN** the package is removed and installed again
- **THEN** the data was never deleted and the owner can sign in

#### Scenario: Homebrew
- **WHEN** a person runs `brew install opentodoapp/tap/opentodo` and `brew services start opentodo`
- **THEN** the server answers on `127.0.0.1:8080` and keeps its data in Homebrew's `var/opentodo`

#### Scenario: A release without a package
- **WHEN** the arm64 `.rpm` of the server is missing from a release run's artifacts
- **THEN** the release fails, naming the package, and nothing is published

### Requirement: The setup token can come from a file

The server SHALL accept the setup token from the file named by `OPENTODO_SETUP_TOKEN_FILE`, read when the first account is
created, and SHALL refuse to start when both `OPENTODO_SETUP_TOKEN` and `OPENTODO_SETUP_TOKEN_FILE` are set. This touches no
synced data, so it has no offline or convergence behaviour.

#### Scenario: Written after start
- **WHEN** OpenTodo starts with `OPENTODO_SETUP_TOKEN_FILE` pointing to a file that does not exist yet, and a companion writes a
  token there a minute later
- **THEN** the first account can be created only with that token

#### Scenario: Wrong token
- **WHEN** a first registration carries a token that is not the file's
- **THEN** the server answers with `setup_token_invalid` and creates nothing

#### Scenario: No file
- **WHEN** the file is missing or empty
- **THEN** the first account is guarded as when no token is configured

#### Scenario: Both set
- **WHEN** both settings are set
- **THEN** the server does not start and says to set only one

### Requirement: Helm chart Gateway API route
The Helm chart SHALL offer an optional Gateway API `HTTPRoute` (`gateway.networking.k8s.io/v1`), off by default, that attaches to the Gateways named in `httpRoute.parentRefs` and sends every path of `httpRoute.hostnames` (none by default: every hostname of the Gateway's listener) to the OpenTodo Service. It SHALL need Gateway API v1.0 or later. It SHALL be usable instead of or beside the Ingress, and enabling it SHALL leave the Ingress and every other rendered manifest unchanged. Enabled without a parent Gateway, the chart SHALL refuse to render and name `httpRoute.parentRefs`. The chart SHALL NOT derive `OPENTODO_BASE_URL` from the route, since TLS ends at the Gateway. The route changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: Default install
- **WHEN** the chart is installed with its default values
- **THEN** it renders no `HTTPRoute`, and the same manifests as before the option existed

#### Scenario: Route through a Gateway
- **WHEN** the chart is installed with `httpRoute.enabled=true`, a parent Gateway `my-gateway` and the hostname `todo.example.com`
- **THEN** an `HTTPRoute` attached to `my-gateway` sends `todo.example.com/` and every path below it to the Service on port 8080

#### Scenario: No Gateway named
- **WHEN** `httpRoute.enabled=true` is set without `httpRoute.parentRefs`
- **THEN** `helm install` and `helm template` fail with a message naming `httpRoute.parentRefs`

### Requirement: Helm chart route labels
The Helm chart SHALL add the labels in `httpRoute.labels` (none by default) to its Gateway API `HTTPRoute`, beside the chart's own labels. Without them, the rendered manifests SHALL be the same as before the option existed. The labels change no data, so offline behaviour and convergence are unaffected.

#### Scenario: No labels set
- **WHEN** the chart is installed with `httpRoute.enabled=true`, a parent Gateway and no `httpRoute.labels`
- **THEN** the `HTTPRoute` carries only the chart's own labels

#### Scenario: Labels set
- **WHEN** `httpRoute.labels` also holds `dns.example.com/public: "true"`
- **THEN** the `HTTPRoute` carries that label and the chart's own labels

### Requirement: A merged release asks for its tag
When a change that adds a new version to the changelog reaches the default branch, a workflow SHALL comment on the pull request that brought it, mention the maintainer and give the commands that tag the exact commit to release. The workflow SHALL hold no permission to create a tag or to write contents.

#### Scenario: The release's pull request is merged
- **WHEN** the pull request that prepares 1.36.0 is merged
- **THEN** it gets one comment that mentions the maintainer and tags the commit the pull request tested, or the squashed commit, as `v1.36.0`

#### Scenario: The changelog is corrected later
- **WHEN** a pull request corrects an entry of a version that was on the default branch before
- **THEN** no comment is written

### Requirement: Tests are not repeated on the same files
On a release tag, a push to the default branch or a scheduled run, CI SHALL skip its test jobs when an earlier run of the same workflow in the same repository passed them on exactly the same files. The earlier run SHALL be a full run on a commit with the same Git tree, or, for a push to the default branch, the run of the pull request that brought it when that branch already held the commit the default branch was on. It SHALL have succeeded, with every test job this run would start successful in it, with no newer red run on the same files, at most 72 hours before a tag, 24 hours before a push and 20 hours before a scheduled run. When any of this cannot be established, every test SHALL run. A release tag SHALL always run the repository checks, the known-vulnerability checks, its own builds, the image's scan and smoke test and every signature itself, and SHALL take no file from the earlier run.

#### Scenario: The tag of a tested release
- **WHEN** a release's pull request passed a full run, is merged with a merge commit and its last commit is tagged the next day
- **THEN** the tag's run links that run, skips the web, server, layout, accessibility, workbench, Android and iOS tests, and builds, scans, signs and publishes the release

#### Scenario: One file differs
- **WHEN** the tagged commit differs from every tested commit in one file
- **THEN** every test runs on the tag

#### Scenario: The earlier run was partial
- **WHEN** the only green run on those files was started by hand with a base, or one of its test jobs was skipped
- **THEN** every test runs on the tag

#### Scenario: Red after green
- **WHEN** a full run passed on the tagged files two days ago and a scheduled run on the same files failed since
- **THEN** every test runs on the tag

#### Scenario: GitHub does not answer
- **WHEN** the earlier runs cannot be read
- **THEN** every test runs

#### Scenario: A pull request behind the default branch
- **WHEN** a pull request whose branch lacks the newest commit of the default branch is merged
- **THEN** the push to the default branch runs its tests

### Requirement: A red full run of the default branch is reported
A scheduled full run of the default branch that fails SHALL open an issue labelled `ci-main` naming the run and the failed jobs, or comment on the open one, and the next green one SHALL close it.

#### Scenario: A break only the full run sees
- **WHEN** a merged change breaks a WebKit layout that its pull request did not check
- **THEN** the next scheduled run fails and the `ci-main` issue names the layout job

### Requirement: The guide's screenshots are taken every night
A workflow SHALL take the screenshots of the user guide from the default branch every night, and from any branch when started by hand, and SHALL upload the pictures that changed with the commit they were taken from. It SHALL hold no write permission. A night on which a screenshot cannot be taken SHALL be reported as any failed nightly check.

#### Scenario: A release after a quiet evening
- **WHEN** a release is prepared and the app has not changed since the night
- **THEN** its screenshots are the ones of the nightly run's artifact, and none is taken again

#### Scenario: A scene stops working
- **WHEN** a change to the app breaks the scene of a screenshot
- **THEN** the next nightly run fails and the `ci-nightly` issue names it
