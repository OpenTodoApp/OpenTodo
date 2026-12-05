# 06 Ecosystem

Everything around the core app: integrations, plugins, add-ons, protocols, deployment platforms and stores. Status as of **2026-12-05**; sources are the `deploy/*/README.md` files, the user guides and the release repositories.

**Status legend**

| Status | Meaning |
| --- | --- |
| 🟢 Live | Published and installable by users from where they expect it |
| 🟡 Usable | Works today, but not in the official store or directory, or not verified end to end |
| 🟠 Submitted | Pull request or review open upstream |
| ⚪ Prepared | Files ready in this repository, not submitted |
| 🔵 Building | OpenSpec change in progress |
| ⚫ Planned | On the roadmap, not started |

## Map

```mermaid
flowchart TB
    core(("OpenTodo<br/>server + web app"))

    subgraph own["Own clients and plugins"]
        ios["iOS app 🟢"]
        android["Android app 🟢<br/>F-Droid 🟠"]
        ot["ot CLI 🟢"]
        ext["Browser extension 🟢"]
        obs["Obsidian plugin 🟡"]
        desktop["Desktop app ⚫"]
    end

    subgraph ai["AI and agents"]
        mcp["MCP server 🟢<br/>Claude, ChatGPT, Gemini connectors"]
        cc["Claude Code plugin 🟢"]
        skills["Agent skills 🟢"]
        assistant["In-app assistant 🟢<br/>Anthropic, OpenAI, Gemini, compatible"]
        stt["Speech to text 🟢"]
    end

    subgraph auto["Automation and home"]
        ha["Home Assistant integration 🟡 HACS custom"]
        haaddon["Home Assistant add-on 🟢"]
        n8n["n8n nodes 🟢 npm"]
        hooks["Webhooks 🟢"]
        channels["ntfy, Pushover, Gotify 🟢<br/>Telegram ⚫"]
    end

    subgraph cal["Calendars and mail"]
        caldav["CalDAV server 🟢<br/>real-client verification 🔵"]
        calsync["Calendar sync 🟢<br/>CalDAV, Google, Microsoft"]
        feeds["iCalendar feeds 🟢"]
        email["Email to task 🟢 IMAP"]
        issues["Issue import 🟢<br/>GitHub, GitLab"]
    end

    subgraph content["Content"]
        themes["Theme gallery 🟢"]
        templates["Template library 🟢"]
        importers["Importers 🟢<br/>about 20 apps"]
    end

    core --- own
    core --- ai
    core --- auto
    core --- cal
    core --- content
```

## Own clients and plugins

| Item | Where | Status | Notes |
| --- | --- | --- | --- |
| iOS / iPadOS app | `mobile/ios` | 🟢 App Store, TestFlight | `ios-shell` 73 %, `ios-distribution` 51 %, `apple-shortcuts` 9 % |
| Android app | `mobile/android` | 🟢 Google Play, GitHub releases · 🟠 F-Droid (waiting for first build) | `play-production` 83 %; reproducible builds in CI |
| `ot` CLI | `cmd/ot` | 🟢 release binaries | Linux, macOS, Windows, amd64 and arm64 |
| Browser extension | `extension/` | 🟢 Chrome Web Store, Firefox Add-ons | v0.6.5, own changelog |
| Obsidian plugin | `obsidian/` → `obsidian-opentodo` | 🟡 release repository at 1.16.0, not in Obsidian's community directory | `make obsidian-review` runs the directory's checks |
| Claude Code plugin | `deploy/claude-plugin` → `opentodo-claude` | 🟢 marketplace repo, tag v1.16.0 | Published by CI on every release |
| Agent skills | `skills/` | 🟢 release assets | `opentodo-agent-skill.zip`, `opentodo-mcp-skill.zip` |
| Desktop app | n/a | ⚫ `desktop-shell` | Installed PWA meanwhile |
| Push relay | `cmd/opentodo-push-relay` | 🔵 `ios-push-relay` 31 % | Default host `push.open-todo.app` in code; docs page not written yet |

## Integrations with outside software

| Integration | Where | Status | Notes |
| --- | --- | --- | --- |
| Home Assistant integration | `OpenTodoApp/opentodo-homeassistant` | 🟡 HACS custom repository, v0.1.0 | Not in the HACS default list; zones change `home-assistant-zones` 75 %, "integration side follows" |
| Home Assistant add-on | `deploy/homeassistant` → `opentodo-homeassistant-addons` | 🟢 add-on repository by URL | Runs the server on HA OS / Supervised |
| n8n community nodes | `OpenTodoApp/n8n-nodes-opentodo` | 🟢 npm `n8n-nodes-opentodo` 0.1.1 | Tested with OpenTodo 0.13 (README), last change 2026-11-18 |
| MCP | `internal/mcp`, `/mcp` | 🟢 | 59 tools, resources and prompts; OAuth 2.1 for Claude, ChatGPT and Gemini connectors; relay for E2EE accounts |
| In-app assistant | `internal/assistant` | 🟢 off by default | Anthropic, OpenAI, Gemini, any OpenAI-compatible endpoint (Ollama, LM Studio, OpenRouter, Mistral) |
| Speech to text | `internal/stt` | 🟢 | Owner's OpenAI-compatible transcription service |
| CalDAV | `internal/caldav`, `/dav/` | 🟢 · 🔵 `caldav-verified` 37 % | Apple Reminders, Thunderbird, DAVx⁵ / Tasks.org; WebDAV-Push |
| Calendar sync | `internal/calsync` | 🟢 | iCloud, Fastmail, Nextcloud, any CalDAV, Google, Outlook / Microsoft 365 |
| Calendar feeds | `internal/calfeed` | 🟢 | Subscribe to others' `.ics`; publish tasks as `.ics` |
| Webhooks | `internal/webhook` | 🟢 | HMAC-signed, retries, recipes for HA, n8n, Telegram |
| Notification channels | `internal/channels` | 🟢 ntfy, Pushover, Gotify, signed webhook (Apprise) · ⚫ Telegram (postponed 2026-11-10) | |
| Web push | `internal/push` | 🟢 | VAPID; Android shell via UnifiedPush |
| Email to task | `internal/email` | 🟢 IMAP poller · ⚫ built-in SMTP receiver (idea) | |
| Outgoing email | `internal/mail` | 🟢 SMTP | Invitations, resets, digest |
| Issue import | `internal/issues` | 🟢 GitHub, GitLab | Jira and Linear links recognised as origins only |
| Single sign-on | `internal/oidc` | 🟢 any OIDC provider | Verification with Authentik and Keycloak is a future idea |
| Backups | `internal/backup` | 🟢 disk, S3, WebDAV, optional encryption | |
| Importers | `internal/importer` | 🟢 | Todoist (file and API), TickTick, Things, OmniFocus, Super Productivity, Microsoft To Do, Apple Reminders, Google Tasks, Any.do, Asana, Linear, Notion, Trello, Vikunja, Tududi, ICS, CSV, JSON, OpenTodo |
| Maps | `internal/maps` | 🟢 on by default, proxied | The only default outbound call |

## Content repositories

| Item | Where | Status |
| --- | --- | --- |
| Theme gallery | `OpenTodoApp/themes` → open-todo.app/themes | 🟢 community themes, featured list, kit |
| Template library | `templates/` (12 templates) | 🟢 compiled into the app and the site bundle |

## Deployment platforms and stores

```mermaid
flowchart TB
    img["ghcr.io/opentodoapp/opentodo<br/>:stable :1 :1.16 :latest"]
    bin["Static binaries<br/>GitHub releases"]
    chart["Helm chart<br/>oci://ghcr.io/opentodoapp/charts"]

    subgraph live["🟢 Live"]
        direction TB
        unraid["Unraid CA"]
        dokploy["Dokploy"]
        portainer["Portainer community"]
        railway["Railway"]
        runtipi["Runtipi (own store)"]
        haadd["HA add-on (own repo)"]
        pika["PikaPods"]
        insta["InstaPods"]
    end
    subgraph submitted["🟠 Submitted"]
        direction TB
        umbrel["Umbrel"]
        casaos["CasaOS"]
        cosmos["Cosmos Cloud"]
        easypanel["Easypanel"]
        truenas["TrueNAS"]
    end
    subgraph prepared["⚪ Prepared"]
        direction TB
        coolify["Coolify (needs 1,000 stars)"]
        caprover["CapRover"]
    end
    subgraph diy["🟡 Bring your own"]
        direction TB
        docker["Docker / Compose"]
        podman["Podman Quadlet"]
        synology["Synology"]
        fly["Fly.io (untested)"]
        render["Render Blueprint"]
        caliber["Caliber Node"]
        k8s["Kubernetes"]
    end

    img --> live & submitted & prepared & diy
    chart --> k8s
    bin --> diy
```

| Platform | Files | Status | Reference |
| --- | --- | --- | --- |
| Docker / Compose | `Dockerfile`, `docker-compose.yml` | 🟢 reference install | [docker.md](../docs/self-hosting/docker.md) |
| Single binary | release assets | 🟢 | [README](../README.md#single-binary) |
| Kubernetes (Helm) | `deploy/helm` | 🟢 OCI chart published by `helm.yml` on `v*` tags (0.15.0–1.16.0, five releases missing); Artifact Hub listing | [kubernetes.md](../docs/self-hosting/kubernetes.md) |
| Unraid | `deploy/unraid` → `opentodo-unraid` | 🟢 listed in Community Applications | [unraid.md](../docs/self-hosting/unraid.md) |
| Dokploy | `deploy/dokploy` | 🟢 listed (Dokploy/templates#1265) | [dokploy.md](../docs/self-hosting/dokploy.md) |
| Portainer | `deploy/portainer` | 🟢 community list (Lissy93/portainer-templates#160) | [portainer.md](../docs/self-hosting/portainer.md) |
| Railway | `deploy/railway` | 🟢 railway.com/deploy/opentodo | [railway.md](../docs/self-hosting/railway.md) |
| Runtipi | `deploy/runtipi` → `opentodo-runtipi` | 🟢 own app store (official store closed to new apps) | [runtipi.md](../docs/self-hosting/runtipi.md) |
| Home Assistant OS | `deploy/homeassistant` → `opentodo-homeassistant-addons` | 🟢 add-on repository | [home-assistant-addon.md](../docs/self-hosting/home-assistant-addon.md) |
| PikaPods | external | 🟢 managed, revenue share to the project | [pikapods.md](../docs/self-hosting/pikapods.md) |
| InstaPods | external | 🟢 managed (linked from README, no guide page) | n/a |
| Umbrel | `deploy/umbrel` | 🟠 getumbrel/umbrel-apps#6251 | [umbrel.md](../docs/self-hosting/umbrel.md) |
| CasaOS / ZimaOS | `deploy/casaos` | 🟠 IceWhaleTech/CasaOS-AppStore#1104 | [casaos.md](../docs/self-hosting/casaos.md) |
| Cosmos Cloud | `deploy/cosmos` | 🟠 azukaar/cosmos-servapps-official#329 | [cosmos.md](../docs/self-hosting/cosmos.md) |
| Easypanel | `deploy/easypanel` | 🟠 easypanel-io/templates#1702 | [easypanel.md](../docs/self-hosting/easypanel.md) |
| TrueNAS | `deploy/truenas` | 🟠 truenas/apps#6240 | [truenas.md](../docs/self-hosting/truenas.md) |
| Coolify | `deploy/coolify` | ⚪ waiting for 1,000 stars (now 1,113) | [coolify.md](../docs/self-hosting/coolify.md) |
| CapRover | `deploy/caprover` | ⚪ not submitted | [caprover.md](../docs/self-hosting/caprover.md) |
| Render | `deploy/render` | 🟡 Blueprint from the public repo, no store | [render.md](../docs/self-hosting/render.md) |
| Fly.io | `deploy/fly` | 🟡 usable, never run on a real account | [fly.md](../docs/self-hosting/fly.md) |
| Synology | `deploy/synology` | 🟡 nothing to submit | [synology.md](../docs/self-hosting/synology.md) |
| Podman | `deploy/podman` | 🟡 nothing to submit | [podman.md](../docs/self-hosting/podman.md) |
| Caliber Node | docs only | 🟡 custom app, not in its catalogue | [caliber-node.md](../docs/self-hosting/caliber-node.md) |

Every template shares the facts in [deploy/deploy.json](../deploy/deploy.json) (image, port, data dir, user, health check, variables); `scripts/deploy-check.mjs` (part of `make check`) fails when one drifts.

## Directory listings

| Listing | How | Status |
| --- | --- | --- |
| awesome-mcp-servers | fork `OpenTodoApp/awesome-mcp-servers`, branch `add-opentodo` | 🟠 PR branch prepared upstream |
| lofi.so (local-first directory) | fork `OpenTodoApp/lofi.so`, branch `add-opentodo` | 🟠 PR branch prepared upstream |
| Artifact Hub | `deploy/helm/artifacthub-repo.yml` | 🟢 |

Whether the two listing pull requests were opened and merged is not visible from this session; check the upstream repositories.

Next: [07 Repositories and sites](07-repos-and-sites.md).
