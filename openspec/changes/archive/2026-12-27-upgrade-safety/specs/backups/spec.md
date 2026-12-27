## MODIFIED Requirements

### Requirement: Restore procedure
The binary SHALL offer `restore <archive>`, which verifies the manifest checksum, decrypts when needed, refuses newer schema versions, keeps a timestamped safety copy of the database, replaces it, writes each attachment file after checking its size and checksum (renamed into place) while keeping files the archive lacks, and migrates on the next start. It SHALL refuse to run while a server holds the database. The command SHALL also take a database copy the server made itself, before an upgrade or a restore, with the same integrity and schema checks. The web app restore SHALL do the same. `docs/backups.md` SHALL document both.

#### Scenario: Successful restore
- **WHEN** the operator stops the server, runs `opentodo restore backup.tar` and starts the server
- **THEN** accounts, tokens, projects, tasks, attachments with their files and the operation log match the archive and a safety copy of the previous database exists

#### Scenario: Newer archive
- **WHEN** an archive produced by a newer schema version is restored with an older binary
- **THEN** the command exits non-zero naming both versions and changes nothing

#### Scenario: Same result from the web app and the CLI
- **WHEN** the same archive is restored once with `opentodo restore` and once from Settings → Backups on identical servers
- **THEN** both servers end with the same accounts, projects, tasks, attachments and operation log, each with a safety copy and a new log generation

#### Scenario: Corrupt attachment file
- **WHEN** an attachment entry's checksum does not match the manifest
- **THEN** the restore fails with an integrity error before replacing the database and the data directory is unchanged

#### Scenario: Archive without attachments
- **WHEN** an archive made before attachments existed is restored
- **THEN** the database is restored as before and the attachment directory is left as it is

#### Scenario: Copy made before an upgrade
- **WHEN** the operator stops the server and runs `opentodo restore` with a `opentodo.db.pre-upgrade-<schema>-<timestamp>` file
- **THEN** the database is the one from before the upgrade with a new log generation, the replaced database is kept as a safety copy, and the version that wrote it starts on it
