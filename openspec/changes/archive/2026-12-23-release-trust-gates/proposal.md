# Release trust gates: what the release chain may hold, checked on every pull request

## Why

The release chain already publishes only what passed CI, from pinned inputs, with signed and attested artefacts (`ci-release-gates`). This change adds defence in depth around it, so the parts that decide what users receive are checked by machines on every pull request rather than by memory:

- The workflows themselves get static analysis, like the Go and TypeScript code already do.
- A release is built only from commits that reached `main`, and from nothing another run left in a cache.
- What each workflow may hold (secrets, environments, write permissions, triggers) is listed in one place, so any change to it is an explicit, reviewable edit.
- The web app's shipped npm packages get the same known-vulnerability gate the Go modules have, plus a licence and install-script check.

## What Changes

- **Workflow analysis.** `make workflow-lint` runs zizmor at one exact version on `.github/`; the `checks` job fails on a high finding. Reviewed exceptions are `# zizmor: ignore[rule] reason` comments on their line.
- **Release builds from main only.** `scripts/release/check-tag-origin.sh` runs first in the two jobs that read signing keys (`web-sign`, `android-sign`) and stops a tag whose commit is not on `main` (the only branch whose ruleset requires a pull request and CI); everything after them waits on them.
- **No caches on tags.** On `v*` tags, setup-go, setup-node and setup-gradle run without a cache and the published image builds with `no-cache`; setup-node never turns on caching by itself (`package-manager-cache: false`).
- **No install scripts for the shipped web build.** `web-build` and the Dockerfile install with `npm ci --ignore-scripts`.
- **Narrow tokens.** The package-manager jobs ask their GitHub App token for `contents: write` only.
- **Trust list.** `scripts/repo-checks.test.mjs` lists, per workflow, the secrets, environments and write permissions it holds, and fails on any difference; `pull_request_target` is refused everywhere and `workflow_run` is allowed only for the nightly retry, which now checks that the run came from this repository. Once `refuse` in `internal/websign/release-keys.json` is `true` on the base branch, a change setting it back fails.
- **npm dependencies.** `make deps-audit` (`npm audit --omit=dev --audit-level=high`) runs in the `checks` job. Shipped packages in every npm lockfile need a licence on an AGPL-3.0-compatible list, and only `esbuild` and `fsevents` may declare install scripts.
- **Docs.** The threat model gains a "Compromised maintainer account or repository" profile and a "Release pipeline" component; the push relay gets its own component and review-scope item. `AGENTS.md` states how agents merge by how sensitive the change is.

No change to the server, the web app, the op log or any environment variable. Operators see nothing different; release runs take a little longer without caches.

Out of scope: turning on refusal of unsigned web app updates (a separate, one-way decision), and signing outside GitHub. Advances the ROADMAP's 1.0 hardening.

## Capabilities

### Modified Capabilities
- `self-hosting`: adds release trust gates.

## Impact

`.github/workflows/*`, `Dockerfile`, `Makefile`, `scripts/release/check-tag-origin.sh`, `scripts/repo-checks.test.mjs`, `AGENTS.md`, `docs/security/`. No dependency is added to the app; zizmor runs in CI through `pipx`.
