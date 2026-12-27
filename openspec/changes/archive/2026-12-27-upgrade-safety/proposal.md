# Proposal

## Why

The handbook and the stability page say a backup is taken before migrations run. The server never took one: starting 1.31.0 on a database written by 1.20.0 moves its schema from 83 to 88 and leaves no copy. An older binary started on that database also runs without a word, although it does not know the newer schema. Going back after a bad upgrade therefore depends on a scheduled backup the person may not have.

Packages of the server (the next change) make this more pressing, since an upgrade then arrives with the rest of the system's updates.

## What Changes

- **A copy before an upgrade.** When a numbered migration is pending, the server first copies the database in the data directory. When it cannot, it does not migrate and says why.
- **An older version refuses a newer database**, naming both schemas and the copy to go back to.
- **`opentodo restore` takes such a copy**, with the same checks as an archive.
- **Settings lists the copies** with the safety copies of a restore, so the owner can delete one.
- **One optional variable**, `OPENTODO_UPGRADE_COPY=off`, for a database too large to hold twice.
- The docs say what the server does.

**Out of scope:** down-migrations; copying attachment files (migrations only change the database); a warning in the app before an upgrade; new texts in Settings.

ROADMAP.md: none of its rows. It prepares the server packages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `self-hosting`: the copy before an upgrade and the refusal of a newer database.
- `backups`: the restore command takes a database copy.
- `backup-restore`: the list of safety copies includes the upgrade copies.

## Impact

- **Code:** `internal/store` (open and migrate), `internal/backup` (restore, safety copies), `internal/config`, `cmd/opentodo`.
- **Disk:** up to two more copies of the database. An upgrade without room for one is refused.
- **Start time:** the first start after an upgrade takes as long as one full copy of the database.
- **Behaviour people may notice:** rolling the image back to an older release without restoring no longer starts, once both releases have this change.
- No new mandatory variable, no change to the op log, no route, no dependency.
