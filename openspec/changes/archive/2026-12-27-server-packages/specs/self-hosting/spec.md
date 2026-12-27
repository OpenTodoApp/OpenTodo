## ADDED Requirements

### Requirement: Server packages
Every release SHALL attach the server as a `.deb` and an `.rpm` package named `opentodo`, for amd64 and arm64, holding that release's own binary, and a release missing one SHALL fail before it is published. A final release SHALL also publish the server to the project's Homebrew tap as `opentodo`, checked against the release's `SHA256SUMS`; a release candidate SHALL NOT.

A Linux package SHALL install a systemd service that runs as its own unprivileged user, can write only to `/var/lib/opentodo`, and listens on the loopback address until the administrator sets another. Its settings file SHALL be readable by root only and SHALL survive upgrades unchanged. Upgrading SHALL restart the service only if it was meant to run. Removing or purging a package SHALL stop the service and SHALL NOT delete the data. Devices that are offline during an upgrade SHALL sync afterwards from where they were, as with any restart.

Before a release publishes the packages, a check SHALL install, upgrade from the latest release, remove and reinstall both formats under a running systemd.

#### Scenario: Install on Debian
- **WHEN** an administrator installs the `.deb` on a machine that never had OpenTodo
- **THEN** the service runs as the user `opentodo`, starts at boot, and answers on `127.0.0.1:8080` and on no other address

#### Scenario: Install on Fedora
- **WHEN** an administrator installs the `.rpm`
- **THEN** the service is installed and not started, and the installer prints the command that starts it

#### Scenario: Upgrade
- **WHEN** a newer package is installed while the service runs with changed settings
- **THEN** the new version runs with the same settings and the owner signs in to the same data

#### Scenario: Upgrade of a stopped service
- **WHEN** a newer package is installed while the service is stopped
- **THEN** the service stays stopped

#### Scenario: Removal
- **WHEN** the package is removed and installed again
- **THEN** the data was never deleted and the owner can sign in

#### Scenario: Homebrew
- **WHEN** a person runs `brew install opentodoapp/tap/opentodo` and `brew services start opentodo`
- **THEN** the server answers on `127.0.0.1:8080` and keeps its data in Homebrew's `var/opentodo`

#### Scenario: A release without a package
- **WHEN** the arm64 `.rpm` of the server is missing from a release run's artifacts
- **THEN** the release fails, naming the package, and nothing is published
