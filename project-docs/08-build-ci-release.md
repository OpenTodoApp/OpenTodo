# 08 Build, CI and release

Detailed guides: [CONTRIBUTING.md](../CONTRIBUTING.md), [docs/contributing/tests-and-checks.md](../docs/contributing/tests-and-checks.md), [RELEASING.md](../RELEASING.md), [docs/contributing/openspec.md](../docs/contributing/openspec.md).

## Development workflow

```mermaid
flowchart LR
    idea["Idea or issue"] --> propose["/opsx:propose<br/>openspec/changes/#lt;name#gt;:<br/>proposal, design, specs, tasks"]
    propose --> apply["/opsx:apply<br/>code + tests, tick tasks"]
    apply --> frag["changelog.d/#lt;Section#gt;/#lt;name#gt;.md"]
    apply --> docsu["docs/ + make docs"]
    apply --> shots["UI change: make preview, make shots<br/>1280 and 390 px, light and dark"]
    frag & docsu & shots --> pr["Pull request<br/>make check = CI"]
    pr --> merge["merge to main<br/>(:latest image)"]
    merge --> archive["/opsx:archive<br/>specs merged into openspec/specs"]
```

Non-negotiables for every change are in [AGENTS.md](../AGENTS.md): specs before behaviour, writes through ops, additive op schema, auth by default, no telemetry and no new mandatory env vars, small dependencies within the bundle budget.

## Make targets that matter

| Target | What it does |
| --- | --- |
| `make run` | Build web + server into `bin/opentodo`, run on :8080 |
| `make dev` | API on :8080, Vite with hot reload on :5173 |
| `make check` | Everything CI runs: Go and web lint, staticcheck, deadcode, modernize, tests, fmt, UI lint, i18n, docs, templates, news, OpenSpec validation, deploy templates, repo checks |
| `make web` | Build the web app into `internal/web/dist` (needed before Go tests that import `internal/web`) |
| `make docs` / `make docs-check` | Regenerate help and roadmap pages, check docs front matter and links |
| `make preview` / `make shots` | Run the app with seeded data, screenshot screens |
| `make bundle-budget` | First-load size gate |
| `make android` / `make ios` | Shell builds and tests |
| `make obsidian`, `make extension`, `make cli` | Client builds |
| `make perf` | Performance budgets on a 10,000-task account |

## CI

```mermaid
flowchart TB
    trigger["push / pull_request / merge_group / tag v* / schedule"]
    trigger --> changes["changes<br/>path filter"]

    changes --> web["web-build · web · web-scale<br/>web-sign (tag, approved)"]
    changes --> server["server<br/>go test, vet, staticcheck"]
    changes --> ui["layout · a11y-screens<br/>ui-storybook · ui-a11y · ui-visual"]
    changes --> clients["cli · extension · obsidian · skill"]
    changes --> mobile["android · android-sign · ios"]
    changes --> checks["checks<br/>fmt, i18n, docs, openspec, deploy, repo"]
    changes --> site["docs-site · site-bundle"]

    web & server & ui & clients & mobile & checks & site --> result["result<br/>required check"]
    result --> image["image · docker<br/>multi-arch, SBOM, provenance"]
    image --> release["release<br/>(tag only)"]
    release --> play["play: internal track"]
    release --> tf["ios-testflight → App Store review"]
    release --> cc["claude-plugin"]
    release --> op["obsidian-plugin"]
```

| Workflow | When | Purpose |
| --- | --- | --- |
| `ci.yml` | every PR, merge queue, `main`, tags, schedule | The matrix above |
| `nightly.yml` (+ `nightly-retry.yml`) | nightly | Race detector, fuzzing, slow suites, accessibility gate |
| `perf.yml` | scheduled / manual | Time budgets, 10k-task account, median of five |
| `security.yml` | push, schedule | CodeQL (Go, TS/JS), gosec → code scanning |
| `ux-audit.yml` | manual / scheduled | Every screen at 360/768/1280 px, light/dark, EN/DE against the interface budget |
| `ui-baselines.yml` | on change | Visual regression baselines on the `ui-baselines` branch |
| `helm.yml` | PR, `v*` | Lint and render; publish OCI chart and Artifact Hub metadata |
| `android-repro.yml` | manual | Reproducible build check for any tag |
| `ios-testflight.yml`, `ios-walkthrough.yml`, `ios-register-ids.yml` | release / manual | TestFlight upload, simulator walkthrough, bundle id setup |
| `promote-stable.yml` | manual | Repoint `:stable`, roll back |
| `post-reply.yml` | manual | Owner-approved comment as the OpenTodo Bot |

## Release

```mermaid
sequenceDiagram
    autonumber
    actor M as Maintainer
    participant G as GitHub
    participant CI as ci.yml
    participant E as Protected environments
    M->>G: release PR: CHANGELOG from changelog.d, version bumps
    M->>G: annotated tag vX.Y.Z (admins only, ruleset)
    G->>CI: full matrix
    CI->>E: web-signing: sign web app file list
    M-->>E: approve
    CI->>E: signing: android-sign
    M-->>E: approve
    CI->>G: image :X.Y.Z :X.Y :stable (signed, SBOM)
    CI->>G: check image is public, then GitHub release + SHA256SUMS + attestations
    CI->>G: helm chart, claude-plugin, obsidian-plugin (approved)
    CI->>G: Play internal track, TestFlight + App Store review
    M->>M: after: Umbrel digest PR, store update PRs,<br/>Play production rollout, F-Droid check,<br/>redeploy review.open-todo.app, website bundle bump
```

Release artefacts: `opentodo-<os>-<arch>` and `ot-<os>-<arch>` binaries, extension zip, agent skill zips, Android APK and AAB, site bundle `opentodo-site-bundle-<version>.tar.gz`, signed web app file list, `SHA256SUMS`. Release candidates (`-rc.N`) move neither `stable` nor stores.

Versioning: semver; within 1.x the v1 API, sync protocol, op schema, export format, MCP tools and the CLI are stable ([docs/stability.md](../docs/stability.md)). Image tags: `:stable` (latest release), `:1`, `:1.16`, `:1.16.0`, `:latest` (main).

## Quality gates in the codebase

| Gate | Where |
| --- | --- |
| Function ≤ 150 lines, file ≤ 1,100 lines | `internal/codesize` |
| Synced tables written only by `sync` | `internal/writepaths` |
| Every package documented in architecture.md | `scripts/repo-checks.test.mjs` |
| Screens read data only through `src/lib` | ESLint + `web/src/layering.test.ts` |
| Interface budget (scrollers, header actions, row meta ...) | `web/src/app/budget.json` |
| First-load size | `web/bundle-budget.json` |
| Go/TS logic parity | shared `*.vectors.json` fixtures |
| Android: AndroidX only, translations complete, store metadata | Gradle check tasks |
| Deploy templates agree | `deploy/deploy.json` + `scripts/deploy-check.mjs` |

Next: [09 Audit](09-audit.md).
