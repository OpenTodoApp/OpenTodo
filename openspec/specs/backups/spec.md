# backups Specification

## Purpose
Defines scheduled, verifiable backups of the server's data directory to local disk, S3-compatible storage or WebDAV, including snapshot consistency, retention, optional encryption, owner-managed configuration, status reporting, the restore procedure and how devices stay convergent after a restore.

## Requirements

### Requirement: Consistent snapshot
A backup SHALL contain a transactionally consistent copy of the database as of one point in time, taken without stopping the server or blocking writers longer than one checkpoint, then every attachment file in the data directory, streamed from disk, with a manifest giving the application and schema versions, creation time, each part's size and checksum, and whether content is encrypted. Secrets under the data directory SHALL be excluded.

#### Scenario: Backup during activity
- **WHEN** a backup runs while devices are syncing and the API is accepting writes
- **THEN** the archive's database opens cleanly, contains every operation committed before the snapshot began, and the manifest checksum matches the content

#### Scenario: Secrets excluded
- **WHEN** an archive is inspected
- **THEN** it contains no destination credentials and no encryption passphrase

#### Scenario: Attachment files included
- **WHEN** a backup runs on a server holding 3 GB of attachment files
- **THEN** the archive carries each file under `attachments/` after the database, the manifest lists each with its size and SHA-256, and the run's memory use stays at a few megabytes

#### Scenario: File added during the backup
- **WHEN** an attachment is uploaded after the database snapshot was taken but before the archive is complete
- **THEN** the archive is still valid: the file is either absent (its row is absent from the snapshot too) or present as an extra file that a restore keeps and the orphan sweep ignores for seven days

### Requirement: Destinations
Backups SHALL be writable to a local directory (default `<data>/backups`), to an S3-compatible bucket (endpoint, region, bucket, prefix, access key, secret key, path-style option) and to a WebDAV collection (URL, username, password). Uploads SHALL stream so that memory use does not grow with the archive size. A "test destination" action SHALL write and delete a small probe object and report the outcome. No network request SHALL be made to any destination until the owner configured it.

#### Scenario: Test an S3-compatible destination
- **WHEN** the owner saves S3 settings and runs the destination test
- **THEN** a probe object is written under the configured prefix, deleted again, and the result shows success or the destination's error message

#### Scenario: Unreachable WebDAV server
- **WHEN** a scheduled backup cannot reach the configured WebDAV URL
- **THEN** the run is recorded as `failed` with the connection error, the local snapshot is removed, and the next run happens at the next scheduled time

### Requirement: Schedule and retention
The owner SHALL be able to enable a schedule (hourly, daily or weekly at a chosen time, evaluated in the server's time zone) and a retention policy (keep the last N backups, N at least 1 and default 7; optionally keep the newest backup of each of the last H hours, D days and W ISO weeks that have a backup, each 0 = off by default and at most 1000, in the server's time zone; and optionally delete backups older than A days). A backup SHALL be kept when any keep rule keeps it, and the age limit SHALL still delete older backups. Retention SHALL be applied at the destination after a successful run and SHALL never delete the backup just written or the newest backup. With every hourly, daily and weekly rule off, retention SHALL behave exactly as keep-last plus the age limit. Retention runs on the server only: devices, offline or not, and the op log are unaffected, and the settings change only through the owner's settings while the server is reachable. A missed run (server stopped) SHALL execute once at startup when the schedule was due.

#### Scenario: Retention after a run
- **WHEN** the policy keeps 7 backups, 7 exist and a new one succeeds
- **THEN** the oldest is deleted and the newest remains

#### Scenario: Hourly and daily tiers
- **WHEN** hourly backups have run for three days and the policy keeps the last 1, 24 hourly and 3 daily
- **THEN** the backups of the last 24 hours and the newest backup of each of the two days before remain, and the rest are deleted

#### Scenario: Days that have a backup
- **WHEN** the policy keeps 3 daily and backups exist only on the 1st, 5th, 9th and 10th of the month
- **THEN** the newest backups of the 10th, 9th and 5th remain and the backup of the 1st is deleted

#### Scenario: Age limit over the tiers
- **WHEN** the policy keeps 10 daily and deletes backups older than 14 days
- **THEN** a daily backup older than 14 days is deleted, unless it is the newest backup

#### Scenario: Invalid tier
- **WHEN** the owner submits a negative hourly, daily or weekly count, or one above 1000
- **THEN** the settings are refused with an error naming the field and the previous settings stay active

#### Scenario: Missed schedule
- **WHEN** a daily backup was due while the server was stopped and the server starts again
- **THEN** a backup runs shortly after startup and the schedule continues from the configured time

### Requirement: Optional encryption at rest
When the owner sets a passphrase, archives SHALL be encrypted with an authenticated symmetric cipher using a key derived from the passphrase with a memory-hard function, in a documented streaming format, so that a restore needs only the binary, the archive and the passphrase. The manifest SHALL state that the archive is encrypted. Changing the passphrase SHALL affect future backups only.

#### Scenario: Encrypted archive without passphrase
- **WHEN** a restore is attempted on an encrypted archive without the passphrase
- **THEN** the restore fails before touching the data directory, naming the missing passphrase

#### Scenario: Tampered archive
- **WHEN** a byte of an encrypted archive is modified and a restore is attempted
- **THEN** the restore fails with an integrity error and the current database is unchanged

### Requirement: Owner-managed configuration and secrets
Backup settings SHALL be manageable by the owner from Settings and through `GET`/`PUT /api/v1/backups/settings`; members SHALL be refused. Credentials and the passphrase SHALL live only in a secrets file under the data directory readable by the server alone, SHALL never be returned by the API (only their presence) and SHALL never be logged. Optional `OPENTODO_BACKUP_*` variables MAY preset settings; UI changes take precedence. With nothing set, no backup runs.

#### Scenario: Member is refused
- **WHEN** a signed-in member requests any `/api/v1/backups/*` route
- **THEN** the response is a 403 `forbidden` error

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches `/api/v1/backups/settings`
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Invalid settings
- **WHEN** the owner submits an S3 destination without a bucket or a retention count of 0
- **THEN** the response is a 400 `invalid_input` error naming the field and the previous settings remain active

### Requirement: Status and manual run
`GET /api/v1/backups` SHALL report the enabled state, next scheduled run, the last run (time, outcome, size, duration, error) and the recent history; `POST /api/v1/backups/run` SHALL start a backup immediately and return 202. Settings SHALL show the same information. Because backups run on the server, the screen SHALL show the last fetched status while offline and disable actions until the connection returns.

#### Scenario: Back up now
- **WHEN** the owner triggers a manual backup
- **THEN** the status shows a run in progress, then its outcome and size without a page reload

#### Scenario: Run already in progress
- **WHEN** a manual run is requested while a backup is running
- **THEN** the response is a 409 `conflict` error and no second run starts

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

### Requirement: Devices stay convergent after a restore
The server SHALL carry a log generation identifier that changes on every restore and SHALL include it in sync responses. A client that sees a generation other than the one it stored SHALL reset its cursor, keep its outbox, re-emit every local field with its stored timestamp and device as new operations, then re-pull, so post-backup edits win by the ordinary last-writer-wins rule. Offline clients SHALL do this on their next successful exchange.

#### Scenario: Edits after the backup survive
- **WHEN** a task was created on a device after the backup, the server is restored from that backup, and the device syncs
- **THEN** the task exists on the server again and on every other device after their next sync, and no duplicate task is created

#### Scenario: Two devices re-seed concurrently
- **WHEN** two devices with different local edits both detect the new generation and re-seed
- **THEN** every field ends with the value carrying the greatest stored timestamp on the server and on both devices

### Requirement: Archives can be read back from destinations
Every destination kind (local directory, S3-compatible bucket, WebDAV collection) SHALL support reading an archive back by name as a stream, so that a restore never holds the whole archive in memory. Reading SHALL only accept names of OpenTodo archives, never paths, and SHALL report the destination's error without exposing credentials.

#### Scenario: Read back from S3
- **WHEN** the owner restores an archive that lives in the configured S3 bucket
- **THEN** the server downloads it by streaming into its data directory, and memory use does not grow with the archive size

#### Scenario: Path in an archive name
- **WHEN** a request names `../opentodo.db` or any name that is not an OpenTodo archive
- **THEN** it is refused with 400 `invalid_input`, and no destination is contacted

### Requirement: One archive format for hosted and self-hosted data
A tenant export from a host, and the owner's download of a hosted tenant, SHALL be the same backup archive format as a self-hosted backup, readable by `opentodo restore` and by tenant creation from an archive, in both directions. A restored archive SHALL get a fresh log generation, so devices re-send their local changes and converge as after any restore.

#### Scenario: Self-hosted to hosted
- **WHEN** a self-hosted owner's backup archive is used to create a hosted tenant
- **THEN** the tenant contains the same data, and encrypted archives ask for their passphrase as in a restore

#### Scenario: Hosted to self-hosted
- **WHEN** a hosted tenant's archive is restored with `opentodo restore` into an empty data directory
- **THEN** the self-hosted server starts with the tenant's accounts and data, and its owner signs in with the same credentials

### Requirement: Backups check free space first
Before a backup run takes its snapshot, the server SHALL check that there is room for the snapshot (about the database and its write-ahead log) and for the archive (the snapshot plus attachments, uncompressed), plus a 64 MiB margin, on the filesystem each is written to. A run without room SHALL fail at once with an error that says there is not enough free disk space for a backup and how much is needed.

#### Scenario: Disk nearly full
- **WHEN** a scheduled or manual backup starts and the disk cannot hold the snapshot and the archive
- **THEN** the run is recorded as failed with "not enough free disk space for a backup" and the space needed, and nothing is written

#### Scenario: Local destination on another disk
- **WHEN** the local destination folder is on another filesystem than the data directory
- **THEN** the data directory only needs room for the snapshot

### Requirement: Backup temporary files
For the local destination the archive SHALL be written in the destination directory and renamed into place there, never staged in the data directory and copied. Snapshots and archive files left behind by an interrupted run SHALL be removed when the server starts.

#### Scenario: Crash during a backup
- **WHEN** the server crashed during a backup and starts again
- **THEN** the snapshot and the partial archive it left are removed, and archives already complete are kept

### Requirement: Restore extraction is bounded by the manifest
A restore (command line or web) SHALL check, before extracting anything, that the staging directory's filesystem has room for every file the archive's manifest lists, plus the margin. Every listed entry SHALL have exactly the size its manifest entry gives, and at most that many bytes SHALL be written for it; a manifest with a negative size, or an entry whose size differs, SHALL fail the integrity check.

#### Scenario: Entry larger than its manifest entry
- **WHEN** an archive's database or attachment entry is larger than the size in its manifest
- **THEN** the restore stops with an integrity error and nothing beyond the listed size is written

#### Scenario: Manifest larger than the disk
- **WHEN** the files a manifest lists do not fit on the disk
- **THEN** the restore is refused with the space it needs before any file is extracted

### Requirement: Large archives reach S3 and slow destinations
Archives larger than 100 MiB SHALL be uploaded to an S3-compatible destination as a multipart upload in 64 MiB parts, each signed with its own payload hash; a failed part SHALL abort the upload. Requests to a destination SHALL have no fixed overall time limit; a request SHALL fail when nothing was sent or received for 5 minutes.

#### Scenario: Archive above 5 GB
- **WHEN** a backup archive is larger than a single S3 PUT allows
- **THEN** it is uploaded in parts and assembled at the destination

#### Scenario: Failed part
- **WHEN** the destination refuses one part of a multipart upload
- **THEN** the run fails with the destination's error and the upload is aborted

#### Scenario: Slow line
- **WHEN** an upload keeps making progress but takes longer than 30 minutes
- **THEN** it completes; only a destination that stops answering for 5 minutes fails the run

### Requirement: Destination connections stay with the destination

Requests to an S3 or WebDAV destination SHALL connect directly and SHALL NOT use a proxy from the `HTTP_PROXY` or `HTTPS_PROXY` environment variables. A destination's redirect SHALL be followed at most 3 times and only to the scheme and host (with port) of the configured destination; a redirect anywhere else SHALL fail the request with `cross_host_redirect` before any request is sent to the other host. Private and local network destinations stay allowed, because only the operator configures them. Backups are server-side and create no ops, so offline behaviour and convergence are unaffected.

#### Scenario: Proxy variables are ignored

- **WHEN** the server runs with `HTTPS_PROXY` set and a backup runs to a configured destination
- **THEN** the request goes directly to the destination and never to the proxy

#### Scenario: Redirect within the destination

- **WHEN** a WebDAV destination answers a request with a redirect to another path on the same scheme and host
- **THEN** the request follows it and the run continues

#### Scenario: Redirect to another host

- **WHEN** a destination answers with a redirect to another host, or from https to http
- **THEN** the run fails with `cross_host_redirect`, and the other host receives no request

### Requirement: Download a backup from the browser
The owner SHALL be able to download the whole server as one backup archive from Settings → Server → Backups and from `GET /api/v1/export/archive`, in the format the web restore and `opentodo restore` read, made from a consistent snapshot while writes continue. The download SHALL need the owner's recently confirmed session or an `admin` API token, SHALL be refused on the demo, SHALL carry `Cache-Control: no-store`, SHALL keep nothing on the server and SHALL be recorded in the audit log as `export.requested` with format `archive`. There SHALL be no address that gives the archive without a credential, and a browser request another site started SHALL be refused. One download SHALL run at a time. On a self-hosted server with a backup passphrase the archive SHALL be encrypted with it, as scheduled backups are; a hosted tenant's archive SHALL NOT be encrypted. The card SHALL say what the file contains and whether it is encrypted. Like every backup action it runs on the server: offline the button is disabled and says so. It reads the server's data and changes nothing, so devices stay convergent; a restore of the file behaves as any restore.

#### Scenario: Owner downloads a backup
- **WHEN** the owner selects Download archive with a recently confirmed session
- **THEN** the browser saves an `opentodo-….tar.gz` file that `opentodo restore` restores, and the audit log records `export.requested` with format `archive`

#### Scenario: Encrypted with the backup passphrase
- **WHEN** a backup passphrase is set and the owner downloads a backup
- **THEN** the file ends in `.tar.gz.enc`, a restore without the passphrase fails naming it, and a restore with it succeeds

#### Scenario: Stale session
- **WHEN** the owner's session was confirmed longer ago than the fresh window
- **THEN** the route answers 403 `reauth_required`, sends nothing, and the web app asks for the password before downloading

#### Scenario: Not the owner
- **WHEN** a member, an anonymous request, or a `full`, read or agent token requests the archive
- **THEN** the answer is 403 `forbidden`, 401 `unauthorized` or 403 `insufficient_scope`, and nothing is sent

#### Scenario: Offline
- **WHEN** the device is offline on the Backups page
- **THEN** the download button is disabled and the card says the download needs a connection

#### Scenario: Link from another site
- **WHEN** a page on another site links or navigates the owner's browser to the archive
- **THEN** the answer is 403 `bad_origin` and nothing is sent or audited
