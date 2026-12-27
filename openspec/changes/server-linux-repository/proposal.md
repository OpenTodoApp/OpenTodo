# Proposal

## Why

The server ships as a `.deb` and an `.rpm` since `server-packages`, but a person downloads each new version by hand. A server that is not updated misses security fixes, and `apt upgrade` or `dnf upgrade` is where administrators expect them.

## What Changes

- **A signed APT and RPM repository at `packages.open-todo.app`** with the server and `ot`, on Cloudflare R2. Every final release publishes to it.
- **The publish job checks what is already there** before it signs again, so someone who can write to the storage cannot get a package signed.
- **A check installs the server from it** after each release and every night.
- The guide explains how to add it, once the first release is served.

**Out of scope:** moving `ot`'s own repository away from GitHub Pages: its address stays and keeps working. Automatic, unattended upgrades: that stays the administrator's choice. Alpine.

ROADMAP.md: adds its row.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `self-hosting`: the server's package repository.

## Impact

- **Code:** `scripts/release/linux-repo.sh` (two packages, checks), `scripts/release/r2-repo.sh`, `.github/workflows/packages.yml`. No change to the server.
- **Accounts:** a Cloudflare R2 bucket and a token limited to it, three new secrets in the `release` environment. Without them the job warns and is skipped.
- **Storage:** five versions, about 0.6 GB.
- `ot`'s repository on GitHub Pages goes through the same script: published `.rpm` files are no longer signed again at every release.
