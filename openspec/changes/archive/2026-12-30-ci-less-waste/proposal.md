# CI repeats less

## Why

The organisation shares 20 hosted Linux runners, and pull requests spend more time waiting for one than running: a code change needs 10.5 minutes of work and takes 25 on a typical day, 71 on a bad one (23 to 30 December 2026, 5,967 runs). About 15% of the minutes repeat work whose answer is already known:

- The pull request that takes the baselines off `main` only deletes PNGs, and runs the whole path tier: 54 times in 8 days, 5,000 minutes.
- A run started by hand for the heavy jobs repeats every job the pull request runs on the same commit: 6,900 minutes.
- Two of three pull requests change no Go, and CodeQL analyses the Go code again for them; `govulncheck` runs twice on each pull request.

## What Changes

- A run by hand with `base` runs only the heavy jobs, and reports as `Heavy jobs result`. With `whole` it runs the whole path tier.
- A visual baseline counts as an interface change, not as code; removed ones count as nothing in a run by hand.
- On a pull request, CodeQL reads Go only when Go changed, and `govulncheck` runs only in the server job.

## Out of scope

- What the merge queue, `main`, release tags and the nightly run. Every test still runs where it ran.

No product change, no new dependency, no new environment variable.
