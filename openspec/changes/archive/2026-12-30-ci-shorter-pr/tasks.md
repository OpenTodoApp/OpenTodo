## 1. Visual comparison

- [x] 1.1 `scripts/ui-check/affected.mjs` chooses the stories. Verify: `node --test scripts/ui-check/affected.test.mjs`
- [x] 1.2 `.github/workflows/ci.yml` compares them on as many runners as they need. Verify: `node --test scripts/repo-checks.test.mjs`

## 2. Server job

- [x] 2.1 `go-checks` beside `server`, for Go changes only. Verify: `node --test scripts/repo-checks.test.mjs`

## 3. Docs

- [x] 3.1 `docs/contributing/tests-and-checks.md` says what a pull request compares. Verify: `make docs-check`
