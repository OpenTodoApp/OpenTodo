# 09 Audit (2026-12-05)

A read of the main repository at `ad3df1d` (release 1.16.0), the ten other repositories of the organisation, the deploy templates and the public sites. The goal was a map ([01](01-system-overview.md) to [08](08-build-ci-release.md)) and a list of what to fix. No code was changed.

## Summary

The core is in very good shape. The architecture is simple and enforced by tests (one write path, additive schema, auth by default, package size limits, layering rules, Go/TS parity vectors, bundle and interface budgets), the docs are unusually complete, and the release pipeline is signed, reproducible and gated. The risks are around the edges: **a long tail of nearly finished work**, **status text that drifts from reality** across READMEs, ROADMAP and docs, **satellite repositories that fall behind the core**, and a **single maintainer** on every approval path.

```mermaid
quadrantChart
    title Findings by impact and effort
    x-axis Low effort --> High effort
    y-axis Low impact --> High impact
    quadrant-1 Plan
    quadrant-2 Do now
    quadrant-3 Batch
    quadrant-4 Reconsider
    Coolify submission: [0.15, 0.7]
    Status drift cleanup: [0.3, 0.65]
    WIP triage: [0.55, 0.85]
    Satellite compat CI: [0.65, 0.6]
    Obsidian directory: [0.22, 0.56]
    HACS default list: [0.4, 0.4]
    Push relay docs: [0.25, 0.55]
    Website bundle bump: [0.1, 0.4]
    Bus factor: [0.8, 0.8]
    Budget comment history: [0.15, 0.15]
    CHANGELOG size: [0.35, 0.2]
    InstaPods page: [0.1, 0.2]
```

## Findings

### P1: do now

| # | Finding | Evidence | Recommendation |
| --- | --- | --- | --- |
| 1 | **Coolify can be submitted.** The template waits for 1,000 GitHub stars; the repository has 1,113. | `deploy/coolify/README.md`; GitHub API | README status updated in #2578. Open the pull request to Coolify's service list (needs the maintainer's account). |
| 2 | **69 open OpenSpec changes, 51 of them at 75 % or more.** Most are phone and shell changes waiting for a device run, plus trust work (`signed-web-app` 70 %, `external-security-review` 86 %, `e2ee-rollback` 61 %). Work in progress this wide hides what is done and makes the ROADMAP hard to read. | `openspec/changes/*/tasks.md` (counts below) | Weekly triage: finish, park (move to "Next" with a reason) or drop. Batch the device verifications into one session per platform. Consider a WIP cap for new changes while the tail is above, say, 20. |
| 3 | **`ios-push-relay` sat in "Next / not started"** although its code is on `main` and the change is 31 % done. (Shipped rows in "Now" are intended: the generated roadmap labels them "Shipped in 1.x".) | `ROADMAP.md` | Fixed in #2578. |

### P2: plan

| # | Finding | Evidence | Recommendation |
| --- | --- | --- | --- |
| 4 | **Push relay has code but no docs.** `cmd/opentodo-push-relay/main.go` points to `docs/push-relay.md`, which does not exist; `internal/push/apple.go` defaults to `https://push.open-todo.app`. | `openspec/changes/ios-push-relay/tasks.md` 7.1 open | Write the page before the relay is turned on anywhere; a dangling pointer in a binary's doc comment is easy to forget. |
| 5 | **Satellites fall behind the core.** n8n nodes say "tested with OpenTodo 0.13" (now 1.16) and last changed 2026-11-18; the Home Assistant integration is 0.1.0, last changed 2026-11-15, while `home-assistant-zones` waits for "the integration's side". | satellite READMEs, git log | Add a scheduled CI job in each satellite that runs its end-to-end tests (`tests_e2e/` exists in both) against `ghcr.io/opentodoapp/opentodo:stable`, and a compatibility line in each README generated from it. |
| 6 | **Store and directory listings to finish.** Obsidian plugin not in the community directory; HA integration only as a HACS custom repository; F-Droid waiting for its first build; five store PRs open (Umbrel, CasaOS, Cosmos, Easypanel, TrueNAS); CapRover prepared, not submitted. | [06 Ecosystem](06-ecosystem.md) | One tracking issue with a row per listing, owner and next step; `make obsidian-review` already runs the directory checks. |
| 7 | **Status text drifts.** `deploy/helm/README.md` says "not yet published" while `helm.yml` publishes on every `v*` tag and `docs/self-hosting/kubernetes.md` links Artifact Hub (and still says "Until then, install from a clone"). `docs/architecture.md` says the third-party Go modules are SQLite, x/crypto and cbor; `go.mod` also has the Anthropic SDK, x/net, x/text, yaml and otel. | files named | Fixed in #2578. Next: make every deploy README's `**Status:**` line machine-readable (`deploy.json` → `status`, `since`, `link`) so `deploy-check` and this folder's tables come from one place. |
| 8 | **Bus factor of one.** The maintainer approves `web-signing`, `signing`, `release` and `promote`, publishes social posts, owns the Play and App Store consoles and the review server. | `RELEASING.md`, `social/AGENTS.md` | Document a break-glass procedure (who holds a second copy of the signing keys, how to rotate them), and consider a second organisation admin for tag creation and environment approval. |
| 8b | **Five releases have no Helm chart** (1.8.0, 1.10.0, 1.13.0, 1.13.1, 1.13.2). `helm.yml` waited 90 minutes for the release image, and those releases' approval gates took longer. | `ghcr.io/opentodoapp/charts/opentodo` tags, failed `helm.yml` runs | Wait raised to 5 hours in #2578. Better still: publish the chart from `ci.yml` after the image job, as the Claude and Obsidian plugins are. |
| 9 | **Satellite mirroring is half automated.** The Claude and Obsidian release repositories are pushed by CI; Runtipi, Unraid and the third-party store PRs are copied by hand after each release (Umbrel digest pin, store update PRs). | `RELEASING.md` § 4 | Let the release job open the follow-up pull requests (Umbrel pin, website `bundle.json`, stores that pin a version) so step 4 becomes "review and merge". |

### P3: batch

| # | Finding | Evidence | Recommendation |
| --- | --- | --- | --- |
| 10 | Website pins bundle v1.15.0; 1.16.0 was released the same day. | `OpenTodoWebsite/bundle.json` | Covered by #9; until then, add the bump to `RELEASING.md` § 4. |
| 11 | InstaPods is linked twice from the README but has no guide page and is missing from the platform table in `docs/self-hosting/README.md`. | README lines 47, 133 | Add `docs/self-hosting/instapods.md` or drop the link. |
| 12 | `web/bundle-budget.json` carries a 40 KB `$comment` with the history of every raise. | file | Keep the rule and the current reason; the history is in git and the pull requests. |
| 13 | `CHANGELOG.md` is 718 KB. | file | Archive sections before 1.0 into `changelog/0.x.md`; the release notes script reads only the newest section. |
| 14 | The source `obsidian/manifest.json` says 0.19.0 while the release repository carries 1.16.0. | both files | If the release job stamps the version, say so in a comment or keep `0.0.0-dev` in the source, like the Android build. |
| 15 | X and Threads handles are still "to be set" a month after the decision. | `social/ACCOUNTS.md` | Claim the handles even before posting. |
| 16 | The two listing forks (`awesome-mcp-servers`, `lofi.so`) have an `add-opentodo` branch; whether the upstream PRs are open or merged is not tracked anywhere in the repos. | `git ls-remote` | Add them to the listings issue (#6); delete the forks once merged. |

## Strengths worth keeping

- **One write path.** Every writer, from a phone to an automation rule, goes through `internal/sync`, and `internal/writepaths` fails the build otherwise.
- **Guard rails as tests**, not conventions: code size, layering, package docs, Go/TS parity, deploy template agreement, interface and bundle budgets.
- **No-config, no-telemetry server**: 172 optional env vars, zero required, one default outbound call (maps).
- **Release integrity**: signed images with SBOM and provenance, reproducible Android builds checked on every tag, signed web app file list, public-image check before release.
- **Docs as product**: every feature has a guide, the docs site and in-app help come from the same files, and the website can only say what a pinned release contains.

## Open OpenSpec changes by completion

| Done | Changes |
| --- | --- |
| < 40 % | `oidc-rsa-sha2-algs` 0/4, `tablet-shells` 0/6, `telegram-channel` 0/14, `apple-shortcuts` 2/22, `ios-push-relay` 9/29, `mobile-native-feel` 5/15, `caldav-verified` 6/16 |
| 40–74 % | `ui-workbench` 9/20, `desk-forms` 11/23, `ios-distribution` 15/29, `e2ee-rollback` 19/31, `signed-web-app` 28/40, `push-due-date` 5/7, `ios-shell` 25/34, and five 2/3 changes |
| ≥ 75 % | 51 changes, mostly phone UI (`phone-*`), shell fixes (`android-*`, `ios-*`), `external-security-review` 38/44, `location-reminders` 16/18, `arabic-rtl` 16/17, `state-fixes` 15/16 |

## How the numbers were taken

```bash
# lines of code
git ls-files 'internal/*.go' 'cmd/*.go' | grep -v _test.go | xargs cat | wc -l
git ls-files 'web/src/*.ts' 'web/src/*.tsx' | grep -vE '\.test\.|stories' | xargs cat | wc -l
# routes and agent tools
grep -rhoE 'handle\("[A-Z]+ /' internal | wc -l
grep -oE '"name": ?"[a-z_]+"' internal/agenttools/testdata/tools_agent_on.golden.json | sort -u | wc -l
# specs and changes
ls openspec/specs | wc -l; ls openspec/changes | grep -v archive | wc -l; ls openspec/changes/archive | wc -l
# completion of a change
grep -c '^\s*- \[x\]' openspec/changes/<name>/tasks.md
```
