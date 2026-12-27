# Visual comparison on pull requests

## Why

A pull request that changes the interface does not compare the workbench screenshots: since ci-pr-fast-tier that waits for the merge queue. The queue has not run since 14 December 2026, and pull requests merge without it, so a changed screen without its new baselines is found by the nightly run on `main`. On 22 December the nightly failed that way on the Habits page, the completed list and the quick add settings.

## What Changes

- A pull request that changes `ui` paths (the web app's sources, the workbench or its checks) builds the workbench and runs the visual comparison, in the same three parts as elsewhere. A story that differs from its baseline fails the pull request, whose `CI result` is required.
- The workbench accessibility check stays off pull requests, as do the layout, real-screen accessibility and phone jobs.
- `docs/contributing/tests-and-checks.md` says so.

Cost: in two full runs the workbench build took about 2 minutes and the slowest part of the comparison 6.5 to 8, beside the web tests that already run: about 20 runner-minutes for each push that changes the interface, nothing for the others.

## Out of scope

- Turning the merge queue back on, and the other jobs that wait for it.
- Pushes to `main`, which still skip the workbench jobs.

No product change, no new dependency, no new environment variable.
