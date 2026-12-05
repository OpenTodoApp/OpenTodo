# 02 Server

The server is one Go module (`github.com/OpenTodoApp/opentodo`), built into one static binary (`CGO_ENABLED=0`) that embeds the web app. It has 74 packages under `internal/`; every one has a row in [docs/architecture.md § Server packages](../docs/architecture.md#server-packages-cmdopentodo-internal), and a repository test fails when one is missing. This page groups them so the shape is visible; the table there is the reference.

Direct Go dependencies are eight: `modernc.org/sqlite`, `golang.org/x/crypto` (argon2), `golang.org/x/net/html` (email and Microsoft To Do HTML to text), `golang.org/x/text` (Unicode folding), `fxamacker/cbor` (passkeys), `anthropics/anthropic-sdk-go` (the assistant's Anthropic provider), `go.yaml.in/yaml/v3` (`ot routines` files) and `go.opentelemetry.io/otel/trace` (a test of the SDK's telemetry). OIDC, web push, WebDAV, Microsoft Graph and the MCP transport are written on the standard library.

## Layers

```mermaid
flowchart TB
    subgraph edge["Edge"]
        mux["net/http mux with method patterns"]
        mw["middleware: auth (session or bearer), origin check,<br/>security headers, rate limits, logging"]
        policy["routes.handle(pattern, policy, handler)<br/>policy.go: auth by default, public(reason), demoDenied()"]
    end

    subgraph transport["Transports"]
        rest["REST /api/v1"]
        syncr["POST /api/v1/sync<br/>GET /api/v1/sync/events (SSE)"]
        dav["/dav/ CalDAV<br/>davroutes"]
        mcpr["/mcp MCP<br/>+ OAuth 2.1 (mcpoauth)"]
        misc["/healthz · /feeds · /share · /t · /n · /public<br/>public pages, feeds, share target"]
        spa["SPA + assets (internal/web)"]
    end

    subgraph app["Application services (built once in tenant/services)"]
        syncsvc["sync.Service<br/>Apply · ApplyStrict · Pull · List/Get"]
        authsvc["auth · webauthn · oidc · mcpoauth · audit"]
        feature["feature services<br/>rules · calsync · calfeed · issues · importer · backup<br/>assistant · agenttools · vault · habits · e2ee · relay ..."]
        delivery["delivery<br/>push · channels · webhook · deliveryq · email · digest"]
    end

    subgraph shared["Shared rules (Go twins of web/src/lib, pinned by shared vectors)"]
        rulespk["recurrence · quickadd · zoned · filter · flow · sector<br/>kept · inbox · urgency · closedlist · daypart · frames<br/>freetime · habits · notelinks · notesearch · reuse · origin · timetrack"]
    end

    subgraph infra["Infrastructure"]
        storepk["store: SQLite, 1 writer + readers, migrations"]
        jobspk["jobs: Job{Name, Next, Run}"]
        outboundpk["outbound: every user-typed URL"]
        settingspk["settings: owner switches, secrets in data/secrets"]
        blobspk["blobs: attachments on disk"]
        ratelimitpk["ratelimit: persistent windows"]
    end

    edge --> transport --> app --> infra
    app --> shared
```

## Packages by domain

| Domain | Packages | What it does |
| --- | --- | --- |
| Boot and composition | `config`, `tenant` (+`services`), `host`, `demo`, `jobs` | Env vars (172 `OPENTODO_*`, none required), wiring of one tenant, multi-tenant host mode, the public demo, the job model |
| Storage | `store`, `blobs`, `settings`, `compaction`, `ids` | SQLite (WAL, `IMMEDIATE` writes, 80 migrations), attachment files, owner settings and secrets, note compaction and vacuum |
| Sync core | `sync`, `syncscope`, `activity`, `notify` | Op schema, last-writer-wins, scopes and membership, materialised reads, post-commit observer and sinks, live wake-ups |
| Identity and security | `auth`, `webauthn`, `oidc`, `mcpoauth`, `audit`, `ratelimit`, `outbound`, `e2ee`, `websign`, `origin` | Passwords (argon2id), sessions, tokens and scopes, TOTP, passkeys, SSO, OAuth for MCP, security audit log, SSRF-safe outbound policy, server side of E2EE, signed web app |
| HTTP | `httpapi` (+`httpx`, `speech`, `maproutes`, `davroutes`), `web`, `caldav`, `mcp` | Router and handlers, embedded SPA, CalDAV protocol, MCP transport |
| Task logic (shared with the web app) | `recurrence`, `quickadd`, `zoned`, `filter`, `flow`, `sector`, `kept`, `inbox`, `urgency`, `closedlist`, `daypart`, `defaultreminder`, `frames`, `freetime`, `timetrack`, `reuse` | Rules that must give the same answer on server and device; each has a TypeScript twin and shared test vectors ([docs/contracts.md](../docs/contracts.md)) |
| Notes and habits | `notelinks`, `notesearch`, `habits` | Note link grammar, note search, habit streaks and strength |
| Automation | `rules`, `ruleval`, `webhook`, `deliveryq`, `channels` | Automation rules and routines, webhooks with HMAC and retries, notification channels (ntfy, Pushover, Gotify, signed webhook) |
| Reminders and push | `push`, `pushrelay`, `davpush`, `digest`, `email`, `mail` | Web push (VAPID, RFC 8291), iOS relay client and relay, WebDAV-Push, weekly digest, email to task (IMAP), outgoing SMTP |
| Calendars | `calfeed`, `calsync` (+`calsynctest`, `graphtest`), `caldav` | iCalendar feeds in and out, two-way sync with CalDAV, Google, Microsoft Graph |
| Import and capture | `importer` (+`sanitize`), `issues`, `templatelib`, `poll` | Import from about 20 sources, GitHub/GitLab issue import, template library, shared poller |
| AI | `assistant`, `agenttools`, `mcp`, `relay`, `stt` | In-app assistant, the one agent tool registry (59 tools) used by MCP and the assistant, relay for E2EE accounts, speech to text |
| Places and media | `location`, `maps`, `imgfit`, `iconset`, `themes` | Task locations, the map tile proxy, image resizing, icon catalogue, theme validation |
| Vault and CLI | `vault`, `cli` | Two-way Markdown folder sync (Obsidian Tasks format), the `ot` client |
| Guard rails (tests only) | `codesize`, `writepaths`, `perf`, `perfseed` | Fail the build on long functions/files, on writes to synced tables outside `sync`, on performance budgets |

## HTTP surface

About 370 routes are registered through `routes.handle`. The REST API is versioned (`/api/v1`), described in [docs/openapi.json](../docs/openapi.json) and served at `/api/v1/openapi.json`; the web client's types are generated from it.

| Area | Prefixes (route count) |
| --- | --- |
| Account | `me` (35), `auth` (12), `mfa` (8), `passkeys` (5), `tokens` (3), `app-passwords` (4), `password-resets` (2), `encryption` (4) |
| Data | `tasks` (20), `projects` (20), `notes` (10), `comments` (3), `habits` (3), `time-entries` (6), `slots` (5), `frames` (5), `places` (2), `attachments` (4), `{collection}` (5), `trash`, `activity`, `members` |
| Sync | `sync` (2): exchange and SSE events |
| Sharing | `workspaces` (22), `workspace-invites` (2), `project-invites` (2), `invitations` (4), `pages` (8), `public` (2), `forms` (5) |
| Automation | `rules` (13), `webhooks` (8), `notification-channels` (6), `routine-emails` (2) |
| Connections | `calendar-sync` (10), `calendar-feeds` (9), `issues` (6), `email-inbox` (3), `relay` (7), `assistant` (2) |
| Reminders | `push` (9), `notifications` (2), `away` (2) |
| Data portability | `import` (7), `export` (2), `backups` (12) |
| Administration | `settings` (33), `users` (8), `audit` (3), `themes`, `health`, `demo` |
| Other protocols | `/dav/` CalDAV, `/mcp` MCP, `/.well-known/` (CalDAV, OAuth metadata), `/feeds/` iCalendar |

Writes from REST become ops with `device = server:<boot id>` and go through `sync.ApplyStrict` (all or nothing). The full writer table is in [docs/architecture.md § Every write is an op](../docs/architecture.md#every-write-is-an-op).

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (REST / ot)
    participant H as httpapi
    participant S as sync.Service
    participant DB as SQLite
    participant O as Observer and sinks
    participant N as Notifier
    C->>H: POST /api/v1/tasks
    H->>H: policy: session+origin or bearer+scope, rate limit
    H->>S: ops (ts = ServerTS, device = server:boot)
    S->>S: validate vs Schema, resolve scope, check role
    S->>DB: ops, op_scopes, scope_fields (LWW) in one tx
    S-->>O: after commit: webhooks, notifications, rules
    S-->>N: NotifyApplied: wake SSE streams of every member
    S->>H: re-read entity from scope_fields
    H->>C: 201 JSON
```

## Background jobs

Every tenant declares its background work once as a list of `Job{Name, Next, Run}` (`internal/tenant/jobs.go`). A self-hosted server runs it with `jobs.Runner`; host mode runs the same list from its shared scheduler.

```mermaid
flowchart LR
    sig["jobs.Signal<br/>wake-ups, committed batches,<br/>PRAGMA data_version probe"] --> runner["jobs.Runner<br/>sleep until earliest Next"]
    runner --> reminders["Reminders<br/>web push + relay"]
    runner --> webhooks["Webhooks and channels"]
    runner --> calendars["Calendar feeds + sync"]
    runner --> issuesj["Issue polls"]
    runner --> digestj["Weekly digest"]
    runner --> rulesj["Rules: events, minute triggers"]
    runner --> backupj["Scheduled backups"]
    runner --> house["Housekeeping<br/>retention, PRAGMA optimize"]
    runner --> compact["Compaction<br/>notes, incremental vacuum"]
    runner --> ckpt["WAL checkpoint"]
    runner --> emailj["Email to task (IMAP)"]
    runner --> demoj["Demo reset (demo only)"]
```

Details, intervals and retry pauses: [docs/architecture.md § Background work](../docs/architecture.md#background-work).

## Storage

- One SQLite database in the data directory, WAL mode, `synchronous=NORMAL`; one writer connection with `BEGIN IMMEDIATE`, a pool of query-only readers.
- Migrations embedded as `internal/store/migrations/NNNN_*.sql`, applied by `PRAGMA user_version` (80 so far).
- Synced data lives in `ops`, `op_scopes`, `scope_fields`, `purges`, `project_scopes`. Only `internal/sync` may write them (enforced by `writepaths`).
- Account data (users, sessions, tokens, settings, webhooks, audit, backups, connections) lives in ordinary tables.
- Files beside the database: `attachments/`, `secrets/*.json` (0600), `push_vapid.pem`, `opentodo.lock`.

## Feature inventory (server side)

| Feature | Where | User guide |
| --- | --- | --- |
| Offline sync of every device | `sync` | [offline-and-sync](../docs/offline-and-sync.md) |
| Sharing with roles, workspaces, public links, task pages | `sync` scopes, `httpapi` | [sharing](../docs/sharing.md), [workspaces](../docs/workspaces.md) |
| End-to-end encryption | `e2ee`, client crypto | [e2ee](../docs/e2ee.md) |
| Reminders: web push, iOS relay, channels | `push`, `pushrelay`, `channels` | [reminders](../docs/reminders.md) |
| Automation rules, routines | `rules`, `ruleval` | [automations](../docs/automations.md), [routines](../docs/routines.md) |
| Webhooks | `webhook`, `deliveryq` | [webhooks](../docs/webhooks.md) |
| CalDAV server, WebDAV-Push | `caldav`, `davpush` | [caldav](../docs/caldav.md) |
| Calendar sync and feeds | `calsync`, `calfeed` | [calendar-sync](../docs/calendar-sync.md) |
| Email to task, weekly digest | `email`, `mail`, `digest` | [email](../docs/email.md) |
| Issue import (GitHub, GitLab) | `issues` | [issue-import](../docs/issue-import.md) |
| Import from about 20 apps, export | `importer` | [import](../docs/import.md) |
| Backups (disk, S3, WebDAV, encrypted) | `backup` | [backups](../docs/backups.md) |
| SSO (OIDC), passkeys, TOTP | `oidc`, `webauthn`, `auth` | [account-security](../docs/account-security.md) |
| MCP server with OAuth | `mcp`, `mcpoauth`, `agenttools` | [mcp](../docs/mcp.md) |
| In-app assistant | `assistant`, `agenttools` | [assistant](../docs/assistant.md) |
| Speech to text | `stt` | [speech-to-text](../docs/self-hosting/speech-to-text.md) |
| Maps proxy | `maps` | [maps](../docs/self-hosting/maps.md) |
| Audit log | `audit` | [SECURITY.md](../SECURITY.md#what-is-logged) |
| Host mode, demo | `host`, `demo` | [host-mode](../docs/self-hosting/host-mode.md), [demo](../docs/self-hosting/demo.md) |

Security model and threat model: [SECURITY.md](../SECURITY.md), [docs/security/threat-model.md](../docs/security/threat-model.md).

Next: [03 Sync and data](03-sync-and-data.md).
