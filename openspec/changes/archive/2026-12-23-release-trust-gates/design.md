# Design: release trust gates

## D1. Gates live in `CI result`
Every new gate runs in an existing job that `CI result` needs (`checks`, `web-sign`, `android-sign`) or in `make repo-check`, so the one required check of the `main` ruleset covers them. Nothing depends on a repository setting.

## D2. zizmor offline, high only
zizmor runs with `--offline` so its result depends only on the commit, and fails on high findings. Medium findings (credential persistence in checkouts, inherited secrets in called workflows) are left for a later pass; the exceptions taken now are commented on their line.

## D3. Tag origin before keys
The check runs in the jobs that read signing keys, right after the checkout, so a refused tag never reaches a key, and every publishing job waits on those jobs already. Only `main` is allowed: it is the only branch whose ruleset requires a pull request and CI, so any other branch would let a direct push through. A patch release merges its fix to `main` first.

## D4. Trust list as a test
A list in `scripts/repo-checks.test.mjs` is simpler than a policy engine and makes every change to what a workflow may hold a visible diff in a file agents treat as most sensitive.

## D5. Licence check on shipped packages only
Dev tooling (test runners, data packages such as `caniuse-lite`) is not distributed, so only non-dev lockfile entries are checked. `khroma` has no licence field in the lockfile; its licence file is MIT, recorded next to the list.

Data model: none. Image size and memory: unchanged.
