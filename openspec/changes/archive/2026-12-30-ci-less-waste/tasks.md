## 1. Runs by hand

- [x] 1.1 `.github/workflows/ci.yml`: `whole`, `light` and the name of the result; the baselines fold asks for the whole tier. Verify: `node --test scripts/repo-checks.test.mjs`
- [x] 1.2 `docs/contributing/tests-and-checks.md` says what a run by hand runs. Verify: `make docs-check`

## 2. Path filter

- [x] 2.1 `scripts/ci-changes.sh`: a baseline turns on only `ui`. Verify: `node --test scripts/repo-checks.test.mjs`

## 3. Security scans

- [x] 3.1 `.github/workflows/security.yml`: Go analysis only for Go changes, `govulncheck` not on pull requests. Verify: a pull request without Go changes is not held by the code scanning rule
