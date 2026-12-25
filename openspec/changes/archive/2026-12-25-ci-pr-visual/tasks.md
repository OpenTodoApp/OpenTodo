## 1. Visual comparison on pull requests

- [x] 1.1 `.github/workflows/ci.yml`: a pull request keeps `ui`, and `ui-a11y` skips `pull_request`. Verify: `node --test scripts/repo-checks.test.mjs`
- [x] 1.2 `docs/contributing/tests-and-checks.md` says what a pull request compares and what to do when a story differs. Verify: `make docs-check`
- [x] 1.3 The pull request of this change, which edits `ci.yml`, runs the visual comparison and skips the workbench accessibility check (run on 9c3a9cfd: three visual parts passed, accessibility skipped)
