# A changed check runs in CI

## Why

Pull request 4204 changed only the layout check's own script. The path filter asked for the layout and accessibility jobs, but not for the web build, because such a script is no `code`. GitHub skips a job whose needed job was skipped, so the run was green without the check that had changed.

## What Changes

- The web build job also runs when the layout or the accessibility jobs do. A pull request's own run stays as it is.

No product change, no new dependency, no new environment variable.
