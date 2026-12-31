# The CI result fails when a job never ran

## Why

On 31 December 2026 GitHub found no Mac for the iOS job of run 52879041105. The job ended as `abandoned`, a result the last job of CI did not know: it looked for `failure` and `cancelled` only, and passed. The same job is the one check `main` requires, so a pull request could merge with a check that never ran.

## What Changes

- The CI result passes only when every job it waits for succeeded or was skipped by its tier.

No product change, no new dependency, no new environment variable.
