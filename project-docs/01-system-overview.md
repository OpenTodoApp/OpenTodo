# 01 System overview

OpenTodo is a **local-first** task manager with a **thin sync server**. Every device keeps a full copy of the account's data and edits it offline; the server keeps an append-only log of field-level operations, resolves it to current values and offers the same data to other devices, scripts and integrations.

One Go binary is the whole server: API, sync, CalDAV, MCP, background jobs and the embedded web app. One SQLite file is the whole database. No other service is required.

## Context

```mermaid
flowchart LR
    user(["Person"])
    owner(["Server owner"])
    agent(["AI assistant / agent"])

    subgraph devices["Devices"]
        pwa["Web app / PWA<br/>browser, installed app"]
        ios["iOS app<br/>Swift shell"]
        android["Android app<br/>Kotlin shell"]
        cli["ot CLI"]
        ext["Browser extension"]
        obs["Obsidian plugin"]
        cal["Calendar apps<br/>CalDAV clients"]
    end

    subgraph server["OpenTodo server (one binary)"]
        api["HTTP: REST, sync, SSE,<br/>CalDAV, MCP, OAuth"]
        core["Sync core<br/>op log + scope_fields"]
        jobs["Background jobs"]
        web["Embedded web app"]
        db[("SQLite<br/>/data")]
    end

    subgraph outside["Outside services (only when configured)"]
        push["Web push services<br/>UnifiedPush"]
        relay["push.open-todo.app<br/>iOS push relay"]
        mail["IMAP / SMTP"]
        idp["OIDC provider"]
        llm["AI model provider"]
        calext["Google / Microsoft /<br/>CalDAV calendars"]
        issues["GitHub / GitLab"]
        hooks["Webhooks, ntfy,<br/>Pushover, Gotify"]
        backup["S3 / WebDAV / disk"]
        maps["Map tiles<br/>(proxied, on by default)"]
    end

    user --> devices
    agent -- MCP / ot --> api
    owner -- settings, env vars --> server

    pwa & ios & android & ext & obs & cli --> api
    cal -- CalDAV --> api
    api --> core --> db
    jobs --> core
    api --> web

    jobs --> push & relay & mail & calext & issues & hooks & backup
    api --> idp & llm & maps
```

Rules that shape the picture (from [AGENTS.md](../AGENTS.md)):

- **Every data write is an op.** Devices, REST, CalDAV, imports, rules, agents: all go through `internal/sync`. Membership, accounts, tokens and settings are ordinary tables, never ops.
- **Auth by default.** Every route declares a policy; public routes need a spec.
- **No outbound call by default** except map tiles. Everything else in the "outside" box exists only once the owner or the user configures it, and goes through `internal/outbound`.
- **Op schema is additive.** Old devices keep working against new servers within 1.x ([docs/stability.md](../docs/stability.md)).

## Containers

```mermaid
flowchart TB
    subgraph bin["opentodo binary (cmd/opentodo)"]
        direction TB
        http["internal/httpapi<br/>router, policies, middleware"]
        routes["route packages<br/>REST · /dav · /mcp · events"]
        services["internal/tenant/services<br/>composition root"]
        domain["domain packages<br/>sync · auth · rules · calsync · assistant · ..."]
        store["internal/store<br/>SQLite: 1 writer + reader pool, WAL"]
        jobs["internal/jobs<br/>one job model"]
        webfs["internal/web<br/>embedded Vite build"]
        http --> routes --> domain --> store
        services -. wires .-> domain
        jobs --> domain
        http --> webfs
    end

    relaybin["opentodo-push-relay<br/>(cmd/opentodo-push-relay)"]
    otbin["ot (cmd/ot)"]
    websign["websign (cmd/websign)<br/>signs the web app file list"]

    otbin -- REST --> http
    domain -- content-free wake --> relaybin -- APNs --> apple["Apple Push"]
```

| Binary | Source | Role |
| --- | --- | --- |
| `opentodo` | `cmd/opentodo` | The server. Subcommands: `healthcheck`, `restore`, `reset-owner-password`, `mfa-reset`, `version` |
| `ot` | `cmd/ot` → `internal/cli` | Command-line client over the REST API, `ot vault` folder sync |
| `opentodo-push-relay` | `cmd/opentodo-push-relay` → `internal/pushrelay` | Run by the project: forwards content-free wake-ups to APNs for the iPhone app |
| `websign` | `cmd/websign` | Release tool: key generation and signing of the web app's file list |
| `perfseed` | `cmd/perfseed` | Dev tool: seeds large datasets for performance budgets |

## Deployment modes

```mermaid
flowchart LR
    subgraph self["Self-hosted (default)"]
        a1["1 process"] --> t1["1 tenant"] --> d1[("1 data dir")]
    end
    subgraph host["Host mode (OPENTODO_HOST_URL)"]
        a2["1 process"] --> r["tenant registry<br/>host-name routing"]
        r --> t2["tenant A"] --> d2[("data A")]
        r --> t3["tenant B"] --> d3[("data B")]
        r --> sched["shared scheduler"]
    end
    subgraph demo["Demo (OPENTODO_DEMO=true)"]
        a3["demo.open-todo.app"] --> sb["sandbox per visitor<br/>reset nightly"]
    end
```

- **Self-hosted**: the normal case; jobs run in the process that holds `<data>/opentodo.lock`.
- **Host mode**: one process, many tenants opened on demand, for operators of hosted services ([docs/self-hosting/host-mode.md](../docs/self-hosting/host-mode.md)).
- **Demo**: hidden owner, private short-lived sandbox per visitor, deny list in `internal/httpapi/demo.go`.

Next: [02 Server](02-server.md).
