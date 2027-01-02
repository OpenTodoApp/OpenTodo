# The guide's screenshots are ready before the release

## Why

Every release retakes the guide's screenshots by hand, which takes 30 to 75 minutes of its preparation. For 1.36.0 a scene had stopped working on main some time before, and only the release found it.

## What Changes

- A workflow takes the screenshots every night on the default branch, and by hand on any branch, and uploads the ones that changed. It writes nothing to the repository.
- A scene that fails opens the nightly issue, as any nightly check.
- The release check stays: `make release-prepare` still refuses screenshots older than the app.

No product change, no new dependency, no new environment variable.
