# OpenTodo project documentation

Technical and project documentation for maintainers and contributors: what OpenTodo is made of, how the parts connect, what exists around it and in what state. Every diagram is Mermaid, so GitHub renders it in place.

This folder is **not** the user guide. `docs/` is the published documentation (open-todo.app/docs and in-app Help); every page there needs front matter and passes `make docs-check`. This folder sits outside that pipeline on purpose: it is a map for the people who build the project, and it links into `docs/` for the detail instead of repeating it.

Snapshot: **2026-12-05**, `main` at `ad3df1d`, latest release **1.16.0** (2026-12-04).

## Contents

| Page | What it covers |
| --- | --- |
| [01 System overview](01-system-overview.md) | The whole system on one page: actors, server, clients, outside services |
| [02 Server](02-server.md) | The Go binary: layers, packages by domain, HTTP surface, background jobs, storage, features |
| [03 Sync and data](03-sync-and-data.md) | The op log, sharing scopes, the sync exchange, end-to-end encryption, the data model |
| [04 Frontend](04-frontend.md) | The React PWA: layers, data access, modules, feature map, phone UI, service worker |
| [05 Apps and clients](05-apps.md) | iOS and Android shells, the `ot` CLI, the browser extension, the Obsidian plugin, the push relay |
| [06 Ecosystem](06-ecosystem.md) | Integrations, plugins, add-ons, deployment platforms and stores, each with its status |
| [07 Repositories and sites](07-repos-and-sites.md) | Every repository of the organisation and every public site, and how they are kept in step |
| [08 Build, CI and release](08-build-ci-release.md) | `make`, the CI jobs, the release pipeline and what it publishes |
| [09 Audit](09-audit.md) | Findings of the 2026-12-05 audit and recommendations, by priority |

## OpenTodo at a glance

| | |
| --- | --- |
| What | Self-hosted, local-first task manager: tasks, projects, notes, habits, calendar, sharing, AI assistant |
| Licence | AGPL-3.0 |
| Server | Go (toolchain 1.27), one static binary, SQLite (pure Go `modernc.org/sqlite`), ~196k lines of Go plus ~153k lines of Go tests |
| Web app | React 19 PWA, Vite, Tailwind, Dexie (IndexedDB), ProseMirror + Yjs; ~192k lines of TS/TSX, ~1,000 test files; embedded in the binary |
| Phone apps | Native shells around the web app: Android (Kotlin, ~13k lines), iOS (Swift, ~9k lines) |
| Other clients | `ot` CLI (Go), browser extension (MV3, plain JS), Obsidian plugin (TS) |
| Interfaces | REST `/api/v1` (~370 routes), sync protocol, CalDAV, MCP (59 agent tools), webhooks, iCalendar feeds |
| Languages | 13 UI languages (incl. Arabic RTL, Japanese, Simplified Chinese) |
| Specs | OpenSpec: 146 live capability specs, 69 open changes, 812 archived changes |
| Images | `ghcr.io/opentodoapp/opentodo` (`linux/amd64`, `linux/arm64`), distroless, non-root |

## How to keep this folder true

- Update the page when a change alters what it describes (a new package domain, a new client, a store listing that went live). The status tables in [06](06-ecosystem.md) and [07](07-repos-and-sites.md) go stale fastest.
- Numbers above are a dated snapshot; change the date when you refresh them. The commands that produced them are in [09 Audit](09-audit.md#how-the-numbers-were-taken).
- The authoritative references stay where they are: [docs/architecture.md](../docs/architecture.md), [docs/sync.md](../docs/sync.md), [docs/contributing/packages.md](../docs/contributing/packages.md), [ROADMAP.md](../ROADMAP.md), [SECURITY.md](../SECURITY.md). When this folder and those disagree, those win and this folder gets fixed.
