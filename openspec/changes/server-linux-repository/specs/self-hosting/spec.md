## ADDED Requirements

### Requirement: Server package repository
Every final release SHALL publish the server's Linux packages, with those of `ot`, to a signed APT and RPM repository at `https://packages.open-todo.app`, so the server installs and updates with the system's package manager. The five newest versions SHALL stay available. A release candidate SHALL NOT be published there. Without the storage's credentials the publish SHALL be skipped with a warning and the release SHALL be unaffected.

The indexes and every `.rpm` SHALL be signed with the project's package key. A publish SHALL add only files that match the release's `SHA256SUMS`, SHALL first verify what the repository already serves against that key, and SHALL stop without signing or uploading anything when it does not verify. A published version SHALL NOT change afterwards.

After a publish and every night, a check SHALL install the server from the repository and SHALL fail when it does not install or reports another version than the latest release. Upgrading this way SHALL behave as any package upgrade (requirement "Server packages"), offline devices included.

#### Scenario: Update with the system
- **WHEN** a server was installed with `apt install opentodo` or `dnf install opentodo` from the repository and a later release is published
- **THEN** the next `apt upgrade` or `dnf upgrade` installs that release and the running service restarts on it

#### Scenario: A package was changed in the storage
- **WHEN** a published `.deb` no longer matches the signed index, or a published `.rpm` is not signed with the project's key
- **THEN** the next publish fails naming the file, and the repository is left as it was

#### Scenario: A file nobody signed
- **WHEN** the storage holds a `.deb` that the signed index does not name
- **THEN** the next publish removes it and never lists it

#### Scenario: A release is published again
- **WHEN** the publish job runs again for a version the repository already has
- **THEN** the packages of that version keep their checksums

#### Scenario: No credentials
- **WHEN** a final release is published and the storage's credentials are not set
- **THEN** the job warns that this repository was skipped, and every other channel is published
