# 05 Apps and clients

Everything that talks to an OpenTodo server besides the browser. All of them live in the main repository; some are mirrored into release repositories ([07](07-repos-and-sites.md)).

```mermaid
flowchart LR
    server[("OpenTodo server")]

    subgraph shells["Native shells (load the web app from the server)"]
        ios["iOS / iPadOS app<br/>Swift, WKWebView<br/>+ widget, share extension"]
        android["Android app<br/>Kotlin, WebView<br/>AndroidX only"]
        desktop["Desktop app<br/>(planned: desktop-shell)"]
    end

    subgraph clients["Own clients"]
        ot["ot CLI<br/>Go, REST"]
        ext["Browser extension<br/>MV3, plain JS"]
        obs["Obsidian plugin<br/>TypeScript"]
    end

    subgraph agents["Agent packaging"]
        skills["Agent skills<br/>opentodo-cli, opentodo-mcp"]
        cc["Claude Code plugin<br/>MCP + skills"]
    end

    relay["Push relay<br/>push.open-todo.app"]

    ios & android -- "same-origin web app<br/>+ bridge v1" --> server
    ot & ext & obs -- "REST + API token" --> server
    obs -- "sync folder via vault rules" --> server
    skills --> ot
    cc -- "MCP /mcp" --> server
    server -- "content-free wake" --> relay -- APNs --> ios
```

## Phone shells

A shell **never bundles the web app**. It opens the user's own server in a web view, so sessions, IndexedDB, the service worker and every feature behave as in the installed PWA, and the shell needs no release when the web app changes. What only a native app can do goes through a small versioned bridge, `window.opentodoShell` (web side: `web/src/lib/shell.ts`), exposed only on the configured server's origin.

```mermaid
flowchart TB
    subgraph shell["Native shell"]
        setup["Setup: server address,<br/>health check"]
        wv["Web view on the server origin"]
        br["Bridge v1<br/>capabilities[]"]
        native["Native features"]
        bg["Background run<br/>hidden web view, ~hourly"]
    end
    web["Web app (from the server)"]
    setup --> wv --> web
    web -- "scheduleReminders · publishWidget · scheduleGeofences<br/>biometricStore/Read · pushSubscribe · publishFocus<br/>saveFile · haptic · openExternal · painted" --> br --> native
    bg -- "sync, hand over schedule,<br/>backgroundDone()" --> web
```

| | Android | iOS / iPadOS |
| --- | --- | --- |
| Code | `mobile/android`, Kotlin, one module, AndroidX only (checked by `:app:checkDependencies`) | `mobile/ios`, Swift, app + `OpenTodoWidget` + `OpenTodoShare`, no third-party code, XcodeGen project |
| Reminders | Exact alarms, urgent full-screen alarms, re-armed after reboot | `UNUserNotificationCenter`, max 64 pending |
| Push | UnifiedPush (no Google services), RFC 8291 decryption in the app | Background refresh today; push relay in progress (`ios-push-relay`) |
| Widgets | Today, quick add, calendar; project widget in progress | Today (WidgetKit), Focus Live Activity |
| Other | Location reminders (no Play services), share target, fingerprint unlock, Focus notification, file save | Share sheet, Face ID unlock, Live Activity / Dynamic Island, App Shortcuts (Siri, Action Button: `apple-shortcuts` 9 %) |
| Distribution | Google Play (`app.opentodo`), GitHub releases, F-Droid pending; reproducible builds | App Store (`id6832200428`), TestFlight from CI |
| Status | Shipped; `play-production` 83 %, store listing steps open | Shipped; `ios-distribution` 51 %, `ios-shell` 73 % |

The shells feel like websites in places; the plan to make them feel native is [mobile/AUDIT.md](../mobile/AUDIT.md) (React Native was tried and removed on 2026-11-21). Building, signing and the full bridge table: [mobile/README.md](../mobile/README.md). User guides: [docs/ios-app.md](../docs/ios-app.md), [docs/android-app.md](../docs/android-app.md).

## Push relay

`cmd/opentodo-push-relay` (package `internal/pushrelay`) is a separate binary run by the project at `push.open-todo.app`. It holds the iPhone app's Apple push key and forwards **content-free** wake-ups from any OpenTodo server to APNs. It stores and logs nothing per request; servers only hold a sealed handle, never the APNs token. Off until the server owner (`push.apple_relay`) and the user turn it on.

```mermaid
sequenceDiagram
    participant Srv as User's OpenTodo server
    participant R as Push relay
    participant A as APNs
    participant P as iPhone app
    P->>Srv: register (via relay): sealed handle + wake key
    Srv->>R: HMAC-signed wake(handle)
    R->>R: open handle (XChaCha20-Poly1305), rate limit
    R->>A: fixed payload, ES256 provider token
    A->>P: wake
    P->>Srv: fetch due reminders itself
```

Protocol: [internal/pushrelay/PROTOCOL.md](../internal/pushrelay/PROTOCOL.md). Change: `openspec/changes/ios-push-relay` (31 %).

## `ot` command line

`cmd/ot` → `internal/cli`. A REST client with JSON output, exit codes, `--dry-run`, profiles and agent tokens; `ot vault` keeps a Markdown folder in two-way sync (Obsidian Tasks syntax). It decrypts E2EE accounts locally. Shipped with every release for Linux, macOS and Windows. Guide: [docs/cli.md](../docs/cli.md), [docs/vault.md](../docs/vault.md).

## Browser extension (OpenTodo Capture)

`extension/`: Manifest V3 for Chromium and Firefox 128+, plain JavaScript, no dependencies, own version (0.6.5) and [changelog](../extension/CHANGELOG.md). Toolbar popup with quick add, context menu for pages, links, images and selections, screenshots, Gmail and Outlook message links (never the body). Published on the Chrome Web Store and Firefox Add-ons. Guide: [docs/capture.md](../docs/capture.md#browser-extension).

## Obsidian plugin

`obsidian/` (source) → released to `OpenTodoApp/obsidian-opentodo` by CI on every release (the release repository carries the app version, 1.16.0). Sends lines as tasks with a back-link, two-way folder sync with `ot vault` rules, offline queue, E2EE support. **Not yet in Obsidian's community directory**; installed by hand from the release repository. Guide: [docs/obsidian.md](../docs/obsidian.md).

## Agent skills and the Claude Code plugin

- `skills/opentodo-cli/SKILL.md` and `skills/opentodo-mcp/SKILL.md` teach an AI agent to use `ot` and the MCP server safely (agent tokens, dry runs, undo). `skills/skills.go` embeds them: `ot skill` prints the CLI skill, and each release attaches `opentodo-agent-skill.zip` and `opentodo-mcp-skill.zip`.
- `deploy/claude-plugin/upstream` is the whole Claude Code marketplace `OpenTodoApp/opentodo-claude`: the MCP server config, both skills and two task skills (`/opentodo:today`, `/opentodo:plan-week`). CI publishes it on each release. Guide: [docs/claude.md](../docs/claude.md).

## Desktop

Planned (`desktop-shell`, ROADMAP "Next"): the embedded server plus a window, tray icon and native notifications for macOS and Windows. Today the desktop experience is the installed PWA ([docs/install-app.md](../docs/install-app.md)).

Next: [06 Ecosystem](06-ecosystem.md).
