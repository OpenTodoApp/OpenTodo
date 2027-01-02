# Tests that passed on the same files do not run again

## Why

The tag of 1.35.0 ran every test for 43 minutes on files identical to those its pull request had just tested, and releases 1.31, 1.33 and 1.34 lost 20 to 34 minutes more when a flaky test failed there. Of 72 merges, 23 put on main exactly the files the pull request had tested, and main tested them again. Breaks that only a full run shows were found once a day, or by the release itself.

## What Changes

- On a release tag, the test jobs are skipped when a full CI run of the last three days passed on a commit with the same Git tree. The tag still checks, builds, scans and signs everything it ships.
- On a push to main, they are also skipped when the pull request that brought it tested exactly the merged files.
- Full runs of main three times a day instead of once. A red one opens an issue labelled `ci-main`, closed by the next green one; a run on files tested within the last 20 hours does not repeat them.
- `node scripts/ci-tested.mjs --latest` names the newest green full run of main, for whoever starts a release.
- In doubt (GitHub does not answer, a job missing, skipped or not green) every test runs.

No product change, no new dependency, no new environment variable.
