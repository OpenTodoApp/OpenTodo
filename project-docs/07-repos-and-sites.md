# 07 Repositories and sites

## Repositories

All repositories live in the GitHub organisation [OpenTodoApp](https://github.com/OpenTodoApp). The main repository is the **source of truth**: several others are release targets, filled by CI or by hand from a `deploy/<name>/upstream/` folder, and must never be edited directly.

| Repository | Visibility | Role | Source of truth | Last push |
| --- | --- | --- | --- | --- |
| [OpenTodo](https://github.com/OpenTodoApp/OpenTodo) | public | Server, web app, phone shells, CLI, extension, Obsidian plugin source, docs, specs, deploy templates | itself | 2026-12-05 |
| [OpenTodoWebsite](https://github.com/OpenTodoApp/OpenTodoWebsite) | public | open-todo.app: Astro static site, docs site, blog, theme gallery, changelog | itself + the app's site bundle (pinned release) | 2026-12-04 |
| [themes](https://github.com/OpenTodoApp/themes) | public | Community theme documents, featured list, theme kit | itself | 2026-12-04 |
| [obsidian-opentodo](https://github.com/OpenTodoApp/obsidian-opentodo) | public | Obsidian plugin release repository (built `main.js`, `manifest.json`) | `OpenTodo/obsidian/`, CI job `obsidian-plugin` | 2026-12-04 |
| [opentodo-claude](https://github.com/OpenTodoApp/opentodo-claude) | public | Claude Code plugin marketplace | `OpenTodo/deploy/claude-plugin/upstream`, CI job `claude-plugin` | 2026-12-04 |
| [opentodo-homeassistant-addons](https://github.com/OpenTodoApp/opentodo-homeassistant-addons) | public | Home Assistant add-on repository | `OpenTodo/deploy/homeassistant/upstream` | 2026-12-04 |
| [opentodo-runtipi](https://github.com/OpenTodoApp/opentodo-runtipi) | public | Runtipi app store | `OpenTodo/deploy/runtipi/upstream` | 2026-12-04 |
| [opentodo-unraid](https://github.com/OpenTodoApp/opentodo-unraid) | public | Unraid Community Applications template | `OpenTodo/deploy/unraid/upstream` | 2026-11-11 |
| [opentodo-homeassistant](https://github.com/OpenTodoApp/opentodo-homeassistant) | public | Home Assistant integration (HACS), Python | itself | 2026-11-15 |
| [n8n-nodes-opentodo](https://github.com/OpenTodoApp/n8n-nodes-opentodo) | public | n8n community nodes, npm package | itself | 2026-11-18 |
| [social](https://github.com/OpenTodoApp/social) | **private** | Strategy, voice and drafts for X, Threads, LinkedIn, Reddit and the blog | itself | 2026-11-19 |
| [.github](https://github.com/OpenTodoApp/.github) | public | Organisation profile | itself | 2026-10-26 |
| [awesome-mcp-servers](https://github.com/OpenTodoApp/awesome-mcp-servers) | public fork | Listing pull request (`add-opentodo`) | n/a | 2026-11-14 |
| [lofi.so](https://github.com/OpenTodoApp/lofi.so) | public fork | Listing pull request (`add-opentodo`) | n/a | 2026-11-14 |

The repository moved from `pixari/opentodo` to the organisation; images up to 0.14.2 exist only as `ghcr.io/pixari/opentodo` ([deploy/deploy.json](../deploy/deploy.json) `legacy`).

### How they are kept in step

```mermaid
flowchart LR
    subgraph main["OpenTodo (main repo)"]
        src["server, web, mobile, extension"]
        obsrc["obsidian/"]
        ccsrc["deploy/claude-plugin/upstream"]
        haup["deploy/homeassistant/upstream"]
        rtup["deploy/runtipi/upstream"]
        unup["deploy/unraid/upstream"]
        others["deploy/umbrel, casaos, truenas,<br/>cosmos, easypanel, dokploy, coolify ...<br/>(upstream = copy of the PR to a third-party store)"]
        bundle["site bundle<br/>docs, screenshots, tokens, changelog"]
    end

    tag{{"release tag v*"}}
    src --> tag

    tag -- "CI image job" --> ghcr[("ghcr.io/opentodoapp/opentodo")]
    tag -- "CI release job" --> rel[("GitHub release:<br/>binaries, ot, extension zip,<br/>skills, site bundle")]
    tag -- "CI obsidian-plugin" --> obsrepo["obsidian-opentodo"]
    tag -- "CI claude-plugin" --> ccrepo["opentodo-claude"]
    tag -- "helm.yml" --> chart[("oci charts + Artifact Hub")]
    tag -- "CI play / ios-testflight" --> stores["Google Play, TestFlight"]

    obsrc --> obsrepo
    ccsrc --> ccrepo
    haup -. "copied" .-> harepo["opentodo-homeassistant-addons"]
    rtup -. "copied" .-> rtrepo["opentodo-runtipi"]
    unup -. "copied" .-> unrepo["opentodo-unraid"]
    others -. "pull requests" .-> third["third-party stores"]

    rel -- "pinned in bundle.json" --> website["OpenTodoWebsite"]
    themesrepo["themes"] --> website
    social["social (private)"] -. "draft blog PRs" .-> website
```

Rules worth knowing:

- **Edit in `deploy/<name>/upstream/`, never in the published repository.** `make check` (`scripts/deploy-check.mjs`, `scripts/deploy/*.mjs`) compares them with the release they name.
- **The website pins a release.** `OpenTodoWebsite/bundle.json` names the site bundle version; everything the site says about the app (version, docs, screenshots, colours, changelog, import formats) comes from that bundle, never from copied files.
- **Social posts describe released facts only** (`social/AGENTS.md`): what is in a release and in the website's pinned bundle.

## Sites and public endpoints

```mermaid
flowchart TB
    subgraph site["open-todo.app (Astro + nginx, deployed on Coolify)"]
        home["/ home, /features, /get, /themes,<br/>/blog, /changelog, /security, /status,<br/>/about, /support, /press-kit, /privacy"]
        docs["/docs/ user and admin guides<br/>(from the site bundle)"]
        dev["/developers/ API, build a client"]
        learn["/learn/ method and ideas"]
        de["/de/ German pages"]
    end
    demo["demo.open-todo.app<br/>OPENTODO_DEMO=true, nightly reset"]
    push["push.open-todo.app<br/>iOS push relay (in progress)"]
    gh["github.com/OpenTodoApp"]
    ghcr["ghcr.io/opentodoapp"]
```

| URL | What | Owner / host | Status |
| --- | --- | --- | --- |
| https://open-todo.app | Website, docs, blog, themes, changelog | `OpenTodoWebsite`, nginx container on Coolify | 🟢 bundle pinned at v1.15.0 |
| https://open-todo.app/docs/ | User, admin and developer guides | generated from `OpenTodo/docs` via the site bundle | 🟢 |
| https://open-todo.app/themes/ | Theme gallery | `themes` repo | 🟢 |
| https://open-todo.app/blog/ | Blog | `OpenTodoWebsite`, drafts from `social` | 🟢 |
| https://demo.open-todo.app | Public demo, private sandbox per visitor | the server in demo mode | 🟢 |
| https://review.open-todo.app | Review server for Apple and Google reviewers (`stable`, not demo) | Coolify app `open-todo:review` | 🟢 redeploy after each release |
| https://push.open-todo.app | iOS push relay | `opentodo-push-relay` | 🔵 default in code, docs pending |
| https://github.com/OpenTodoApp/OpenTodo | Code, issues, releases | GitHub | 🟢 1,113 stars |
| ghcr.io/opentodoapp/opentodo | Container image | GHCR | 🟢 |
| oci://ghcr.io/opentodoapp/charts/opentodo | Helm chart | GHCR + Artifact Hub | 🟢 |
| apps.apple.com/…/id6832200428 | iOS app | App Store | 🟢 |
| play.google.com/…?id=app.opentodo | Android app | Google Play | 🟢 |
| f-droid.org/packages/app.opentodo | Android app | F-Droid | 🟠 waiting for first build |
| Chrome Web Store, Firefox Add-ons | Browser extension | stores | 🟢 |
| npmjs.com/package/n8n-nodes-opentodo | n8n nodes | npm | 🟢 |
| railway.com/deploy/opentodo | Railway template | Railway | 🟢 |
| pikapods.com/apps/opentodo, instapods.com/apps/opentodo | Managed hosting | partners | 🟢 |
| discord.gg/mmSsuCRduD | Community chat | Discord | 🟢 |
| github.com/sponsors/pixari, buymeacoffee.com/pixari | Funding | maintainer | 🟢 |
| tally.so/r/1W41xQ | User survey | Tally | 🟢 linked from README |
| X / Threads `@opentodoapp` | Social accounts | `social` repo | ⚪ decided 2026-10-30, handle to be confirmed |

Next: [08 Build, CI and release](08-build-ci-release.md).
