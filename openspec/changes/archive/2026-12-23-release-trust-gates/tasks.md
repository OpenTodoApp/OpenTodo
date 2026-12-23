# Tasks

## 1. Gates
- [x] 1.1 `make workflow-lint` (zizmor, exact version, offline, high) in the `checks` job; current high findings fixed or commented — verified by `zizmor --offline --min-severity high .github/` reporting none
- [x] 1.2 `scripts/release/check-tag-origin.sh` first in `web-sign` and `android-sign` — `node --test scripts/release/check-tag-origin.test.mjs`
- [x] 1.3 No caches on tags (setup-go, setup-node, setup-gradle, image `no-cache`), `package-manager-cache: false` everywhere — repo check "release builds use no cache another run wrote…"
- [x] 1.4 `npm ci --ignore-scripts` in `web-build` and the Dockerfile — `npm ci --ignore-scripts && npm run build` in `web/`
- [x] 1.5 App tokens limited to `permission-contents: write` in `packages.yml`
- [x] 1.6 Trust list, triggers and `refuse` checks in `scripts/repo-checks.test.mjs` — `make repo-check`
- [x] 1.7 `make deps-audit` in the `checks` job; licence and install-script check — `make repo-check`

## 2. Docs
- [x] 2.1 Threat model: "Compromised maintainer account or repository", "Release pipeline", "Push relay"; review scope items — `node --test scripts/security-review.test.mjs`
- [x] 2.2 `AGENTS.md`: merging by sensitivity
- [x] 2.3 Changelog fragment; `make docs`, `make docs-check`
