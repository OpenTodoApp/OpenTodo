# Design

## D1. Reuse the hosted owner's download

The hosted tenant's owner download (`multi-tenant-host`) already streams the whole data directory as a backup archive from a database snapshot, with the policy a full-server archive needs. The change registers the same route on every server instead of adding a second one, so the API, the audit event and the web client (`api.downloadServerArchive`, which confirms a stale session and retries) stay one.

## D2. Policy

Unchanged: `ownerOnly(...).Sensitive().DemoDenied()`: the owner, from a session confirmed within the fresh window (otherwise `403 reauth_required`, which the web app answers with the confirm dialog) or an `admin` token; `full`, read and agent tokens get `403 insufficient_scope`, members `403 forbidden`, anonymous `401`. An `admin` token can already point backups at a destination of its choice and run one (`PUT /api/v1/backups/settings`, `POST /api/v1/backups/run`), so accepting it here adds no reach. There is no link or code that works without a credential: the browser fetches the file with its session and saves the blob. A request another site started is refused with `403 bad_origin` (a navigation, or a foreign `Origin` or `Sec-Fetch-Site`): the session cookie is `SameSite=Lax`, so a link on another site would otherwise make a freshly signed-in owner's browser save the server's secrets. The web app's same-origin `fetch` and non-browser clients are unaffected. The response carries `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`; the service worker never handles `/api/`. Nothing is written to the data directory except the database snapshot, removed when the response ends. One download runs at a time (`409 conflict`) and only with free space for the snapshot (`507 insufficient_storage`). Everything that can fail before the first byte (secrets, snapshot, space) is done before the headers go, so a failure is an error status, never an empty file, and the client refuses an empty body. The audit event is recorded before streaming, with a context that outlives the request, so a download dropped near its end is still recorded.

## D3. Encryption

On a self-hosted server with a backup passphrase, the archive is encrypted with it, in the same `OTBK1` format and with the same file name ending as a scheduled backup, so the restore asks for the same passphrase. A hosted tenant's archive is never encrypted: its backup settings belong to the operator, and an operator's preset passphrase must not lock the owner out of their own data. The secrets are read once; if they cannot be read the download fails instead of sending an unencrypted archive.

## D4. Screen

One card on the existing Backups page, after the backups card: the card copy, one row (the existing "Server archive" label, a line on what the file holds, the encryption state as the Encryption row shows it, the existing "Download archive" button), the existing offline notice. No new pattern or layout (SettingsSection + SettingRow, as "Download your data" on a host); no proposal story. Interface budget: a settings page, no list chrome, no shortcut.

## Data model

None. No op, entity, setting or secret. Image size and memory: unchanged on the server (the archive is streamed); the browser holds the file in memory until it is saved, as the hosted download already does.
