## ADDED Requirements

### Requirement: Copy before an upgrade
When a numbered migration is pending on an existing database, the server SHALL first write a consistent copy of it in the data directory, named `opentodo.db.pre-upgrade-<schema>-<timestamp>` and readable only by the server's user, and SHALL migrate only once the copy is complete. When the copy cannot be made, it SHALL change nothing and stop with a message naming the cause. It SHALL keep the newest copy of at most two schema versions, one of them the version being upgraded. `OPENTODO_UPGRADE_COPY=off` SHALL migrate without a copy. Devices are not affected: they work offline during the upgrade and sync afterwards from where they were.

#### Scenario: Upgrade with a migration
- **WHEN** a version with a pending migration starts on an older database
- **THEN** a copy with the older schema and all its data exists beside the upgraded database

#### Scenario: Nothing to migrate
- **WHEN** the server starts on a new database, or on one that is already at its schema
- **THEN** no copy is made

#### Scenario: Not enough space
- **WHEN** the disk cannot hold the copy
- **THEN** the server exits non-zero naming the space needed, no migration ran, and the previous version still starts

#### Scenario: Upgrade that keeps failing
- **WHEN** a migration fails after others were applied and the server is restarted again and again
- **THEN** the copy made before the first of them is still there

#### Scenario: Two processes at once
- **WHEN** two processes of the new version start on the same data directory
- **THEN** one copies and migrates while the other waits, and both serve

### Requirement: A newer database is refused
The server and its maintenance commands SHALL refuse to open a database whose schema is newer than they know, without changing it, with a message naming both schemas and, when a usable upgrade copy exists, the command that restores it. A process already serving when a newer version migrates the database SHALL keep serving (requirement "Rolling updates").

#### Scenario: Going back without restoring
- **WHEN** an older version starts on a database a newer version upgraded
- **THEN** it exits non-zero and its message contains `opentodo restore` with the path of the copy
