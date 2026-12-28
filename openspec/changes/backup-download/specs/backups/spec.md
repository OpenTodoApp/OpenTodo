## ADDED Requirements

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
