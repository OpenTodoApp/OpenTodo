# 04 Frontend

The web app in `web/` is a React 19 progressive web app built with Vite and Tailwind. It is the only UI: browsers, the installed PWA and both phone shells all run it. The build lands in `internal/web/dist` and is embedded in the server binary, so the app is always served by the user's own server, at the version of that server.

Module reference: [docs/architecture.md § Client](../docs/architecture.md#client-web). Interface rules: [docs/interface-guide.md](../docs/interface-guide.md), [docs/design-system.md](../docs/design-system.md).

## Stack

| Concern | Choice |
| --- | --- |
| UI | React 19, Tailwind (via `@tailwindcss/vite`), own component library in `src/ui` (no UI kit) |
| Local data | Dexie 4 over IndexedDB, `dexie-react-hooks` live queries |
| Rich text | ProseMirror + Yjs (lazy chunks) |
| Maps | MapLibre GL (lazy) |
| Build | Vite, `vite-plugin-pwa`, TypeScript (native preview compiler) |
| Tests | Vitest + happy-dom + fake-indexeddb, Storybook (a11y, visual baselines), Playwright end-to-end and layout gates, axe-core |
| Lint | ESLint with layering rules, knip (dead code) |
| API types | Generated from `docs/openapi.json` (`openapi-typescript`) into `src/generated` |

Runtime dependencies are 19 packages; each needs an AGPL-compatible licence, no network calls and a place in the bundle budget (`web/bundle-budget.json`: entry ≤ 148 KB gzip, first load ≤ 712 KB gzip).

## Layers

```mermaid
flowchart TB
    subgraph screens["Screens"]
        app["src/app<br/>desktop and tablet screens, panels, menus,<br/>settings, calendar, notes, assistant, vim"]
        phone["src/phone<br/>phone-only screens (trial → default)"]
        page["src/page<br/>public task and note pages"]
    end
    ui["src/ui<br/>design system: tokens, foundations, Button, Field,<br/>Combobox, overlays, icons, illustrations"]
    subgraph lib["src/lib (data and rules)"]
        read["localData.ts · liveTasks.ts<br/>shared live snapshots"]
        ops["ops.ts mutate() / mutateMany()"]
        syncmod["sync.ts push/pull loop, SSE"]
        db["db.ts Dexie schema + outbox"]
        rules["shared rules: nlp, filter, recurrence,<br/>dates, flow, sectors, urgency, habits ..."]
        crypto["e2ee.ts · crypto.ts · e2eeSync.ts"]
        bridge["shell bridge, push, reminders,<br/>geofences, app badge"]
    end
    gen["src/generated<br/>opSchema.ts, OpenAPI types, help.json"]
    sw["sw.ts + push-sw.js<br/>service worker"]

    app & phone & page --> ui
    app & phone & page --> read & ops
    read --> db
    ops --> db
    syncmod --> db
    syncmod --> crypto
    ops --> rules
    db --> gen
    sw -. serves signed app, push .-> screens
```

Enforced boundaries (ESLint, pinned by `src/layering.test.ts`): screens never open IndexedDB or call `useLiveQuery` directly; they read through named hooks in `src/lib` and write through `mutate()`. Widely read tables have one shared live snapshot instead of a scan per component.

## Data access on the device

```mermaid
flowchart LR
    view["Screen"] -- "useTasks(), useProjects() ..." --> snap["Shared live snapshot<br/>incremental task deltas"]
    snap --> idb[("IndexedDB")]
    view -- "mutate(op)" --> mut["ops.ts"]
    mut -- "one tx" --> idb
    mut --> outbox[("outbox")]
    outbox --> engine["sync.ts"]
    engine <--> server["/api/v1/sync"]
    engine -- "applyOps (LWW)" --> idb
```

The UI never talks to the server for task data. Local edits and remote ops reach the screen through the same path.

## Feature map

```mermaid
mindmap
  root((Web app))
    Capture
      Quick add in 9 languages
      Voice
      Share target and bookmarklet
      Templates library
      Import from about 20 apps
    Plan
      Today, Upcoming, Anytime
      Day, Week, Month, Quarter, Year calendar
      Time blocking, frames, slots
      Objectives, weekly review
      Re-plan the day, Away
    Organise
      Projects, sub-projects, sections, boards
      Labels, custom fields, filters, saved views
      Workspaces
      Flows: parallel, sequential, area
      Reusable lists
    Do
      Focus: Pomodoro, Flowtime
      Time tracking
      Habits
      Routines and automation rules
    Write
      Rich-text notes, daily notes
      Note links and graph
      Comments and mentions
    Share
      Roles and assignments
      Public links, task pages
      Activity feed
    Assist
      In-app assistant
      Proposals with undo
    Settings
      Themes and accent
      E2EE, passkeys, 2FA
      Backups, export
      Connections: CalDAV, calendars, issues, channels
```

Every feature has a user guide in `docs/`; the full list is [docs/README.md](../docs/README.md). Top-level routes: `/` (Today and the lists), `/projects`, `/views`, `/anytime`, `/notes`, `/habits`, `/focus`, `/review`, `/stats`, `/routines`, `/locations`, `/ask`, `/updates`, `/settings`, plus the public `/t/…` task pages and `/n/…` note pages served by `src/page`.

## Phone UI

Below 768 px the app is moving from a responsive desktop layout to dedicated phone screens in `src/phone` (OpenSpec `phone-ui-trial` → `phone-lists` → `phone-all-screens` → `phone-ui-default` → `phone-ui-only`). Today and the task page exist; lists, calendar, board, timeline and triage are in progress. The plan and its state: [ROADMAP.md § Shells that feel native](../ROADMAP.md#shells-that-feel-native) and [mobile/AUDIT.md](../mobile/AUDIT.md).

## Service worker and signed app

```mermaid
sequenceDiagram
    participant B as Browser
    participant SW as Service worker (sw.ts)
    participant S as Server
    B->>SW: navigate
    SW->>S: app-manifest.json (signed file list)
    SW->>SW: verify signature, version, file hashes<br/>(report-only for now)
    SW-->>B: serve app from cache, offline included
    S-->>SW: web push (VAPID, encrypted)
    SW-->>B: notification with Snooze / Done<br/>(written as ops into the outbox)
```

The signed web app (OpenSpec `signed-web-app`, 70 % done) lets an installed app refuse code a compromised server did not get from a release. See [docs/security/signed-app.md](../docs/security/signed-app.md).

## Internationalisation and accessibility

- 13 languages in `src/locales` (en, de, fr, es, it, pt, zh, nl, tr, pl, ru, ja, ar); each catalogue loads lazily. Arabic is right-to-left. Guide: [docs/contributing/add-a-language.md](../docs/contributing/add-a-language.md).
- WCAG 2.2 AA target, keyboard alternative for every drag, axe checks in Storybook and on screens in CI, a nightly accessibility gate. Statement: [docs/accessibility.md](../docs/accessibility.md).

Next: [05 Apps and clients](05-apps.md).
