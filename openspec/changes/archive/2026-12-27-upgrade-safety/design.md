# Design

## Context

`store.Open` opens the writer and runs `Migrate`, which applies each numbered file in its own transaction. Every server start and the two maintenance commands go through it. A web or command-line restore already keeps `opentodo.db.pre-restore-<timestamp>`.

## Decisions

### D1. A copy in the data directory, not a backup run

`VACUUM INTO` writes a consistent copy, write-ahead log included, on the connection that is about to migrate. It needs no settings, destination, passphrase or running service, so it works at the one moment none of those exist yet.

Rejected: running the scheduled backup first. Its settings live in the database being upgraded, its destination may be unreachable, and an upgrade would then wait on the network.

### D2. Only when a numbered migration is pending

A restart, a new database and a release without a migration copy nothing. Columns the Go steps add are additive and arrive with numbered migrations or are harmless to an older version.

### D3. No copy, no migration

Not enough space, a read error or a full disk stop the start before anything changed, and the previous version still runs on the same database. The message names the space needed and `OPENTODO_UPGRADE_COPY=off`. The file is written under a partial name, synced, then renamed, so a file with the final name is always complete.

Rejected: warn and migrate anyway. The person would learn that the way back is missing when they need it.

### D4. One copy per schema version, two versions

The name carries the schema: `opentodo.db.pre-upgrade-<schema>-<timestamp>`. A new copy replaces the one of the same schema, and one other schema stays. A container that restarts in a loop on a failing migration therefore never pushes out the copy of the version that worked.

### D5. An older binary refuses

`PRAGMA user_version` above the binary's latest migration stops the start. During a rolling update the old process is already running, so nothing changes for it; only starting it again is refused. The message gives the exact `opentodo restore` command when a usable copy exists.

### D6. One process upgrades at a time

An advisory lock (`opentodo-upgrade.lock`) covers the copy and the migrations. A second process started at the same time waits, reads the schema again and finds nothing to do.

### D7. `restore` recognises a copy by its name

A file named like a copy the server makes is staged as the undo of a web restore already is: copied, integrity checked, schema checked, given a new log generation. Anything else is still read as an archive.

## Data model impact

None. No entity, field, operation or route changes.

## Size and runtime

No dependency. Memory stays flat: SQLite streams the copy.

## Interface budget

No screen changes. The list of safety copies can hold up to two more rows.

## Risks

- **A small disk refuses an upgrade that worked before.** The message says what to do, and the variable is the way out.
- **A copy keeps data deleted since.** So do backups and safety copies; the copy is readable only by the server's user, at most two stay, and the owner can delete them.
- **Orchestrators that go back by starting the previous image** now see it refuse. Before, it ran on a schema it did not know.
