## Why

A device signed in with full access could do what any full API token can: revoke the person's API tokens and sign out their other apps and devices. A TV or a terminal has no reason to do that, and the less it can do, the less harm it does in the wrong hands. The maintainer chose to take it away from devices (Factory OT-1815).

## What Changes

- A signed-in device's token is refused with 403 `device_refused` when it tries to sign out other apps or devices, revoke API tokens or app passwords, forget trusted devices, or revoke, disable or delete agents. An ordinary API token keeps what it can do.
- The approval screen goes back to its short line: full access sees and changes everything in the account, except the sign-in settings.

## Impact

- `internal/httpapi`: one check on nine routes, with a test.
- The web app's approval line and its translations.
