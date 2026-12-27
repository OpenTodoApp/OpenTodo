# Design

## Context

The release already builds static server binaries with the signed web app inside, and packages `ot` with nfpm. The tap receives a formula per release from `scripts/release/packages.mjs`. The copy before an upgrade and the refusal of a newer database (`upgrade-safety`) make an upgrade by a package manager safe to undo.

## Decisions

### D1. The package is `opentodo`, the client stays `opentodo-cli`

The server is what people mean by OpenTodo, and its command is `opentodo`. Both packages install side by side.

### D2. nfpm on the release's own binary

`scripts/release/server-packages.sh` wraps the binaries that the release ships and signs, so a package never holds another build. The `.deb` and `.rpm` carry the same files. No `.apk`: Alpine has no systemd, and an OpenRC service would be a second thing to maintain without a request for it.

### D3. A service of its own, on this machine only

The package creates the system user `opentodo`. The unit gives it one writable directory, `/var/lib/opentodo` (mode 0700), and drops every capability. It listens on `127.0.0.1:8080`: installing a package must not open a port to the network. `/etc/opentodo/opentodo.env` changes both, belongs to root with mode 0600 because it may hold passwords, and is never replaced by an upgrade.

Each format follows its family: the `.deb` enables and starts the service, respecting `policy-rc.d` and a service the administrator disabled; the `.rpm` leaves starting to the administrator.

Rejected: `DynamicUser`. The maintenance commands need a user to run as.

### D4. An upgrade restarts, a removal keeps the data

An upgrade restarts the service only when it was meant to run: running, starting, or failed. A stopped one stays stopped. Removing the package stops the service and never deletes the data, on purge too.

### D5. Homebrew runs the same defaults through a small script

launchd reads no settings file, so the formula installs a script that sets the defaults, reads `etc/opentodo/opentodo.env` line by line, without running it, and starts the server. Homebrew's upgrade does not restart a service, so the caveats and the guide say to.

### D6. Tested as installed

`scripts/release/server-package-test.sh` runs against a real systemd: install, use the settings, upgrade from the latest release with an account in it, upgrade a stopped service, remove, install again, purge. It runs on every full run (nightly, tags, by hand), before the release job. After publishing, a check installs the formula on macOS and asks the running server.

## Risks

- **No automatic updates on Linux yet.** The guide says so. A signed repository comes with its own change.
- **The packages are not signed.** They are covered by `SHA256SUMS` and the build provenance, like the binaries; the guide links to the check.
- **A hand-made unit in `/etc/systemd/system` wins over the package's.** The guide has the steps to move.
