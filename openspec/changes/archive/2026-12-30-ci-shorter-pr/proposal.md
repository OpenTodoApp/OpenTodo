# Shorter pull requests

## Why

A code pull request needs about 10.5 minutes of runners' work on its longest path and waits for more: up to 15 jobs share 20 runners with every other pull request. Two jobs hold it up:

- The visual comparison opens all 918 stories in three parts of 5 to 7 minutes, also when a change reaches three of them.
- The server job takes 8 minutes, 2 min 20 s of which are static checks that need nothing from it.

## What Changes

- On a pull request the visual comparison opens only the stories the change can reach, on one, two or three runners by their number.
- `go vet`, staticcheck and govulncheck run in a job of their own beside the server job, and only when Go changed.

## Out of scope

- What the merge queue, `main`, tags and the nightly run compare: every story, as before.

No product change, no new dependency, no new environment variable.
