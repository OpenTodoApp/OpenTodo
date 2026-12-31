# Design

## D1. The heavy run has its own name

Someone starts the heavy jobs while the pull request's own run is still going (116 of 289 times that run then failed). A second `CI result` on the same commit, from a run without the tests, could satisfy the required check. So a run by hand for the heavy jobs reports as `Heavy jobs result`. Before, its `CI result` was as good as the pull request's, because it ran the same jobs.

The bot that opens the baselines pull request starts no pull request run, so that one asks for the `whole` tier and keeps the name.

## D2. Baselines are not code

The PNGs under `web/src/ui/__screenshots__` are read only by the visual comparison. A pull request that removes them after the fold changes no story: the same files are on the `ui-baselines` branch.

## D3. Security scans

Two of three pull requests change no Go, so leaving out the Go analysis there would save about 7 minutes of runners each. It cannot be left out: the code scanning rule of `main` holds a pull request while a result that `main` has is missing. Pull request 4128 tried it without the CodeQL Go result and stayed blocked with every check green. Uploading an empty result instead would report a scan that never ran. So CodeQL and gosec stay as they are.

`govulncheck` is no part of the rule. On a pull request it runs in the server job, at the same version, and fails there.
