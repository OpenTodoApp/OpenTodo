## 1. Benchmark

- [x] 1.1 `scripts/perf/reference.mjs`: the browser reference workload, timed at the start of each desktop, phone and notes session by `run.mjs` and reported as `browser-reference`; verified by `PERF_RUNS=2 PERF_ONLY=cold-start node scripts/perf/run.mjs` on a perfseed fixture
- [x] 1.2 `evaluate()` scales the desktop and phone ms and s limits by the reference, capped at the backstop, and the failure names both limits; verified by `node --test scripts/perf/budgets.test.mjs`
- [x] 1.3 `budgets.json` `browserReference` and `docs/performance.md`; verified by `node --test scripts/perf/budgets.test.mjs` and `make docs-check`

## 2. Calibration

- [x] 2.1 This pull request's perf run (`perf.yml`) reports `browser-reference` for desktop and phone on the CI runner; verified by the run's `perf-report/web.json`
- [x] 2.2 `baselines` set to those CI values and stated in the pull request; verified by `node --test scripts/perf/budgets.test.mjs` and the next perf run

## 3. Check

- [x] 3.1 `make check`
