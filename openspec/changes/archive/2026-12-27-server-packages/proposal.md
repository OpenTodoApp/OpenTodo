# Proposal

## Why

People who run OpenTodo without a container install it by hand: download the binary, create a user, write a systemd unit, and replace the file at every upgrade. `ot` already ships as `.deb`, `.rpm` and a Homebrew formula, and people ask for the same for the server.

## What Changes

- **`.deb` and `.rpm` of the server** for amd64 and arm64 as assets of every release: the release's own binary, a hardened systemd service with its own user, a settings file and data in `/var/lib/opentodo`.
- **A Homebrew formula**, `opentodoapp/tap/opentodo`, for macOS and Linux, run by `brew services`.
- **Every full CI run installs, upgrades and removes** both package formats under a running systemd before a release can publish them.
- A guide page, and the handbook points to it.

**Out of scope:** the server in the APT and RPM repository, and with it updates through `apt upgrade` (it needs storage larger than GitHub Pages allows); Windows; the Arch User Repository; the server in Homebrew's own core.

ROADMAP.md: none of its rows.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `self-hosting`: the server's packages and what installing, upgrading and removing them does.

## Impact

- **Code:** `packaging/server/`, `scripts/release/`, `.github/workflows/ci.yml` and `packages.yml`, `Makefile`. No change to the server.
- **Releases:** four more assets, about 25 MB each. A release without them fails.
- **Accounts:** none new. The formula goes to the existing tap with the existing token.
- No new variable, route or dependency of the program. The build uses nfpm at the version `ot`'s packages use.
