## 1. The same files

- [x] 1.1 `scripts/ci-tested.mjs`. Verify: `node --test scripts/ci-tested.test.mjs`
- [x] 1.2 `ci.yml`: the test jobs skip on `tested`, the release's own jobs never do. Verify: `node --test scripts/repo-checks.test.mjs`

## 2. Full runs of main

- [x] 2.1 Three a day, with the `ci-main` issue (`scripts/nightly-alert.sh`)
- [x] 2.2 `RELEASING.md` and `docs/contributing/tests-and-checks.md`
