# attachments Specification

## Purpose
Lets people keep files, images and links on tasks and comments: how attachment metadata is stored and synced, where the bytes live and within what limits, how they are uploaded, served and removed securely, and how all of it works offline and converges.

## Requirements

### Requirement: Attachment entity
An attachment SHALL belong to exactly one parent, a task or a standalone note, and, when its parent is a task, optionally to one comment of that task. It SHALL have a name, a media type, a size in bytes, a digest of the stored bytes, an author, a creation time, an optional removal time and an optional link. Its parent and comment SHALL be immutable after creation. Metadata SHALL be stored and synced as operations in the scope of its parent, created offline and converging by per-field last-writer-wins; file bytes SHALL never travel through the operation log.

#### Scenario: Attach offline
- **WHEN** a user adds a photo to a task while offline and reconnects later
- **THEN** the attachment is listed on the task at once on that device, and on every device that can see the task after their next sync, with the same id, name, size and author

#### Scenario: Attach to a note offline
- **WHEN** a user adds a PDF to the standalone note "Trip to Lisbon" while offline and reconnects later
- **THEN** the attachment is listed under the note at once on that device, and on every device that can see the note after their next sync, with the same id, name, size and author

#### Scenario: Concurrent rename
- **WHEN** two devices rename the same attachment offline and both sync
- **THEN** every device shows the name written with the greater timestamp, and no attachment is duplicated

#### Scenario: Invalid metadata
- **WHEN** a device submits an attachment whose size is not a number, whose name is empty, or whose task or note is not in a scope the author can read
- **THEN** the batch is refused as invalid or the operation is rejected, and nothing is stored

#### Scenario: Two parents
- **WHEN** a device submits an attachment naming both a task and a note, neither, or a note and a comment
- **THEN** the operation is rejected as invalid and nothing is stored

### Requirement: Link attachments
An attachment MAY carry a link instead of a file. A link attachment SHALL have an `http` or `https` URL or a link to another app as `app-links` defines it, no stored bytes, size zero, SHALL not count toward any quota. An `http(s)` link SHALL be shown as a link that opens in a new tab without referrer; a link to another app SHALL be stored as written and open as `app-links` requires, only for the viewer's own list and through its confirmation. The app SHALL open a link attachment only when its URL, as the device reads it after any decryption, is `http`, `https` or such a link to another app: the server cannot check an encrypted URL. Link metadata syncs and converges like every other attachment field, offline too.

#### Scenario: Attach a link
- **WHEN** a user attaches `https://example.org/spec.pdf` to a task
- **THEN** the task lists a link attachment named after the URL's last path segment, opening in a new tab with `rel="noopener noreferrer"`

#### Scenario: Attach a link to another app
- **WHEN** a user attaches `obsidian://open?vault=V&file=Note` to a task through Add a link… or the API without a name
- **THEN** the task lists a link attachment named "Obsidian" whose URL is the address as written, and the operation is accepted by the server

#### Scenario: Unsafe scheme
- **WHEN** a device submits a link attachment whose URL scheme is `javascript`
- **THEN** the operation is rejected as invalid and nothing is stored

#### Scenario: Unsafe scheme inside an encrypted value
- **WHEN** an encrypted account's link attachment decrypts on the device to a `javascript:` or `data:` URL
- **THEN** opening it does nothing, and no page or script runs

### Requirement: Authorship and permissions
Any account that can read a task SHALL be able to attach to it, viewers included. The author SHALL be the submitting account, set at creation; the task, comment, size, digest, link and creation time SHALL be immutable after creation; only the author SHALL rename; the author, project admins and the owner SHALL be able to remove. The server SHALL check these rules per operation at receipt, so refused writes change nothing on any device.

#### Scenario: Viewer attaches
- **WHEN** a viewer of a shared project attaches a file to one of its tasks
- **THEN** the attachment is accepted and visible to every member after sync

#### Scenario: Forged author
- **WHEN** a device submits an attachment whose author names another account
- **THEN** the operation is rejected with reason `forbidden` and nothing is stored

#### Scenario: Rename by someone else
- **WHEN** an editor submits a new name for an attachment another member added
- **THEN** the operation is rejected with reason `forbidden` and the name is unchanged everywhere

#### Scenario: Admin removes
- **WHEN** a project admin removes an attachment a member added
- **THEN** the removal is accepted and the attachment disappears from every member's devices after sync

### Requirement: Attachments on comments
An attachment MAY name a comment of the same task, in which case only that comment's author SHALL be able to add it and it SHALL be shown with the comment. Attachments of a deleted comment SHALL not be shown. Comment attachments sync, work offline and converge like task attachments.

#### Scenario: Attach to own comment
- **WHEN** a member attaches a file while writing a comment and posts it
- **THEN** the comment and its attachment are created in one batch and shown together on every member's devices after sync

#### Scenario: Attach to someone else's comment
- **WHEN** a device submits an attachment naming a comment written by another account
- **THEN** the operation is rejected with reason `forbidden`

#### Scenario: Comment deleted
- **WHEN** the author deletes a comment that carries two attachments
- **THEN** the attachments are no longer shown on any device; the files stay until the comment's task is purged or the attachments are removed

### Requirement: File store under the data directory
File bytes SHALL be stored as one immutable file per attachment under the data directory, written through a temporary file and renamed into place, so an interrupted upload never leaves a partial file under a final name. Reads and writes SHALL stream with bounded buffers, so memory use does not grow with file size. The file store holds no secrets and is part of what backing up the data directory covers.

#### Scenario: Interrupted upload
- **WHEN** a connection drops halfway through an upload
- **THEN** no file exists for the attachment, the metadata still reports it as not uploaded, and the device retries on its next sync

#### Scenario: Large file, small memory
- **WHEN** a 500 MB file is uploaded and then downloaded on a server limited to 128 MB of memory
- **THEN** both transfers complete without the process memory growing with the file

### Requirement: Upload of file bytes
`PUT /api/v1/attachments/{id}/content` SHALL accept the raw bytes of an attachment whose metadata the caller created, as a streamed request body, verify the byte count against the stored size and the digest against the stored digest, and store the file. It SHALL require authentication, SHALL refuse a second upload of an attachment that reads uploaded, SHALL mark an attachment uploaded again without reading the body when its file is already stored but it reads not uploaded, and SHALL enforce the per-file limit and the account quota before reading the body when the length is known.

#### Scenario: Upload after sync
- **WHEN** a device has synced an attachment's metadata and uploads matching bytes
- **THEN** the response is 204, the file is stored, and the attachment's `uploaded_at` is set

#### Scenario: Anonymous request
- **WHEN** a request without credentials sends bytes to the content route
- **THEN** the response is 401 `unauthorized` and nothing is stored

#### Scenario: Digest mismatch
- **WHEN** the uploaded bytes do not hash to the stored digest or their count differs from the stored size
- **THEN** the response is 400 `attachment_mismatch`, the temporary file is removed and the attachment stays not uploaded

#### Scenario: Not the author or unknown
- **WHEN** an account uploads bytes for an attachment it did not create, or for an id that does not exist in a scope it can see
- **THEN** the response is 404 `not_found` and nothing is stored

#### Scenario: Stored file, row not uploaded
- **WHEN** the author uploads bytes for an attachment whose file is stored but which reads not uploaded
- **THEN** the response is 204 and the attachment, and every copy sharing its file, reads uploaded again

#### Scenario: Already uploaded
- **WHEN** bytes are uploaded for an attachment that already has its file
- **THEN** the response is 409 `already_uploaded` and the stored file is unchanged

### Requirement: Upload confirmation is server-authoritative
`uploaded_at` SHALL be written only by the server, as an operation with device `server`, once the file is stored, so every device learns through ordinary sync that the bytes are available. The server's operation SHALL carry a timestamp greater than the field's current winning timestamp, so it wins whatever clock the device that created the row had; an upload whose confirmation could not be recorded SHALL NOT answer success. `/api/v1/sync` SHALL refuse submitted operations whose device is `server`, and the server SHALL reject any device-written `uploaded_at`, on an existing attachment whatever its value, except the author's repeat of `null` while the attachment is not uploaded. Until it is set, clients show the attachment as uploading and offer no download.

#### Scenario: Other device sees availability
- **WHEN** a phone uploads a file and a laptop syncs afterwards
- **THEN** the laptop shows the attachment as available and can open it

#### Scenario: Device clock ahead
- **WHEN** a phone whose clock runs 90 seconds ahead of the server creates an attachment and uploads its bytes
- **THEN** the response is 204, the attachment is listed as uploaded, and the phone itself receives `uploaded_at` on its next sync

#### Scenario: Forged confirmation
- **WHEN** a device submits an `uploaded_at` operation, or any operation with device `server`
- **THEN** the sync request is refused with 400 `invalid_op` or the operation is rejected, and the attachment stays not uploaded

### Requirement: Create through the API
`POST /api/v1/tasks/{id}/attachments` SHALL create an attachment in one request: a multipart body with a `file` part (and an optional `comment_id` field) stores the bytes and writes the metadata operations as the caller with device `server`; a JSON body `{name?, url}` creates a link attachment. It SHALL require authentication, apply the same limits and permissions as the two-step path, honour `Idempotency-Key`, and return 201 with the attachment.

#### Scenario: Script attaches a file
- **WHEN** a script posts a multipart body with a 2 MB PDF to a task it can read, with a bearer token of scope `full`
- **THEN** the response is 201 with the attachment's id, name, type, size, digest and `uploaded_at`, and devices receive it on their next sync

#### Scenario: Anonymous request
- **WHEN** a request without credentials posts to the route
- **THEN** the response is 401 `unauthorized`

#### Scenario: Read token
- **WHEN** a `read` or `agent` token posts to the route
- **THEN** the response is 403 `insufficient_scope` and nothing is stored

#### Scenario: Too large
- **WHEN** the file part exceeds the per-file limit
- **THEN** the response is 413 `attachment_too_large` naming the limit and nothing is stored

#### Scenario: Unreadable task
- **WHEN** an authenticated user posts to a task in a project they are not a member of
- **THEN** the response is 404 `not_found`

### Requirement: List, rename and remove routes
`GET /api/v1/tasks/{id}/attachments` SHALL return the task's non-removed attachments in creation order with their upload state; `PATCH /api/v1/attachments/{id}` SHALL accept `{name}`; `DELETE /api/v1/attachments/{id}` SHALL set the removal time. Writes go through the operation log as the caller and converge with device edits by last-writer-wins. All three SHALL require authentication and apply the authorship rules.

#### Scenario: List
- **WHEN** a member lists the attachments of a task with two files and one removed attachment
- **THEN** the response holds the two files, each with `uploaded` true or false, and not the removed one

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches any of the three routes
- **THEN** the response is 401 `unauthorized`

#### Scenario: Rename by a non-author
- **WHEN** an editor patches the name of an attachment another member added
- **THEN** the response is 403 `forbidden` and the name is unchanged

#### Scenario: Unknown attachment
- **WHEN** an authenticated user deletes an id that does not exist in a scope they can see
- **THEN** the response is 404 `not_found`

### Requirement: Download
`GET /api/v1/attachments/{id}/content` SHALL stream the stored bytes of an attachment the caller can read, support range requests, send the stored size, a strong validator derived from the digest and `Cache-Control: private, no-cache`, so the browser may keep a copy but revalidates it with the server (a 304 while signed in) before every use. Signing out SHALL answer with `Clear-Site-Data: "cache"`, so a browser that honours it drops its cached files and pictures of the site. It SHALL require a session or token and SHALL not reveal whether an unreadable id exists.

#### Scenario: Member downloads
- **WHEN** a viewer of a shared project requests the content of an uploaded attachment of one of its tasks
- **THEN** the response is 200 with the bytes, their length, a validator and the headers of the safe-serving requirement

#### Scenario: Anonymous request
- **WHEN** a request without credentials asks for an attachment's content
- **THEN** the response is 401 `unauthorized`

#### Scenario: Not uploaded or unreadable
- **WHEN** the attachment has no stored file yet, is removed, or belongs to a scope the caller cannot see
- **THEN** the response is 404 `not_found` in every case

#### Scenario: Range request
- **WHEN** a video player requests bytes 0–1048575 of a 40 MB attachment
- **THEN** the response is 206 with exactly that range

#### Scenario: Cached copy after sign-out
- **WHEN** a user viewed an image attachment, signed out, and someone else opens its address in the same browser
- **THEN** the browser cannot show the file without revalidating it, and the server answers 401 `unauthorized`

### Requirement: Downloads are served safely
Every content response SHALL carry `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` and a `Content-Disposition` with the attachment's name. The media type SHALL be the stored type only when it is on the inline allow-list (raster images, PDF, plain text, audio, video); every other type, SVG included, SHALL be served as `application/octet-stream` with disposition `attachment`. Encrypted bytes are always `application/octet-stream`.

#### Scenario: HTML upload cannot run
- **WHEN** an attachment named `page.html` of type `text/html` is downloaded and opened in a tab
- **THEN** it is delivered as `application/octet-stream` with disposition `attachment`, so the browser saves it instead of rendering it on the app's origin

#### Scenario: Image preview
- **WHEN** the app shows a thumbnail of a `image/png` attachment with an `<img>` element
- **THEN** the bytes are served as `image/png` inline under the sandbox policy and the thumbnail renders

#### Scenario: SVG is not rendered as a document
- **WHEN** an `image/svg+xml` attachment is opened directly
- **THEN** it is served as `application/octet-stream` with disposition `attachment`

### Requirement: Per-file and per-account limits
The server SHALL enforce a per-file limit (default 25 MB, 1–2048) and a per-account quota (default 1024 MB, 0 for unlimited), set by the owner and optionally preset once with `OPENTODO_ATTACHMENTS_MAX_FILE_MB` and `OPENTODO_ATTACHMENTS_QUOTA_MB`. The quota counts the stored bytes of the account's non-removed attachments. A creation whose size exceeds the per-file limit SHALL be rejected at receipt so no device ever shows it. An upload in progress SHALL hold its size against the quota until it ends, so parallel uploads cannot together go over it. Restoring a removed attachment whose file is stored SHALL be rejected with reason `quota_exceeded` when it would take its author over the quota, counting the uploads in progress; a restore that fits SHALL hold its size until it is stored, so an upload and a restore that overlap cannot together go over the quota. The device reverts a rejected restore and shows the reason, and devices converge on the attachment staying removed.

#### Scenario: Over the per-file limit
- **WHEN** a device syncs an attachment whose size is 30 MB and the limit is 25 MB
- **THEN** the operations are rejected with reason `too_large`, the device drops the attachment and tells the user the limit

#### Scenario: Quota reached
- **WHEN** an account with 1,000 MB stored and a 1,024 MB quota uploads a 30 MB file
- **THEN** the response is 403 `quota_exceeded` naming the remaining space, nothing is stored, and the app keeps the file queued and shows the reason

#### Scenario: Removal frees quota
- **WHEN** the account removes a 100 MB attachment
- **THEN** its usage drops by 100 MB at once, even though the file stays for the retention period

#### Scenario: Restore over the quota
- **WHEN** an account removes a 100 MB attachment, fills the freed space with new uploads, and then restores the removed one
- **THEN** the restore is rejected with reason `quota_exceeded` and the attachment stays removed on every device

#### Scenario: Restore during an upload
- **WHEN** an account has room for one more 1 MB file, a 1 MB upload is in progress, and a device restores a removed 1 MB attachment
- **THEN** the restore is rejected with reason `quota_exceeded`, the upload is stored, and the account's usage stays within the quota

#### Scenario: Parallel uploads
- **WHEN** an account with room for one more 10 MB file starts two 10 MB uploads at the same time
- **THEN** one is stored and the other answers 403 `quota_exceeded`

#### Scenario: Invalid preset
- **WHEN** `OPENTODO_ATTACHMENTS_MAX_FILE_MB=huge` is set
- **THEN** the process exits non-zero with a message naming the variable

### Requirement: Owner settings route
`GET /api/v1/settings/attachments` SHALL report `{enabled, max_file_mb, quota_mb}` to every signed-in account; `PUT` SHALL be owner-only, validate the bounds, take effect without a restart and be audited as `settings.changed`. With `enabled` false, uploads and creations are refused with 403 `attachments_disabled` and the app hides the controls; existing files stay downloadable. Server state, not an op: online only.

#### Scenario: Owner lowers the limit
- **WHEN** the owner puts `{max_file_mb: 10}`
- **THEN** the response reports the new value, a `settings.changed` audit event names `attachments.max_file_mb`, and the next oversized upload is refused

#### Scenario: Member is refused
- **WHEN** a member sends `PUT /api/v1/settings/attachments`
- **THEN** the response is 403 `forbidden` and the settings are unchanged

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches the route
- **THEN** the response is 401 `unauthorized`

#### Scenario: Out of bounds
- **WHEN** the owner puts `{max_file_mb: 5000}`
- **THEN** the response is 400 `invalid_input` naming the field and the previous settings remain active

### Requirement: Usage display
`GET /api/v1/me` SHALL include `attachments: {enabled, used_bytes, quota_bytes, max_file_bytes}` for the signed-in account, and Settings → Data SHALL show "Attachments: X of Y used" with the per-file limit. The app SHALL keep the last fetched values for offline use and check them before queuing a file.

#### Scenario: Usage shown
- **WHEN** an account with 230 MB of attachments and a 1 GB quota opens Settings → Data
- **THEN** the panel reads "230 MB of 1 GB" and names the 25 MB per-file limit

#### Scenario: Offline check
- **WHEN** the device is offline and the user picks a file larger than the last known per-file limit
- **THEN** the file is refused with the limit named and no operation is created

### Requirement: Upload rate limit
Uploads and API creations SHALL be limited to 120 per account per hour. Beyond that the response SHALL be 429 `rate_limited`; the device keeps its queue and retries later. Downloads are not counted.

#### Scenario: Flood
- **WHEN** an account makes its 121st upload within an hour
- **THEN** the response is 429 `rate_limited`, nothing is stored, and the app shows the file as waiting

### Requirement: Offline queue and upload order
Adding a file SHALL create the metadata operations locally and keep the bytes in the device's local store. The device SHALL push its queued operations first and upload bytes only for attachments whose operations the server accepted, oldest first, retrying on reconnect until confirmed. Removing an attachment before its upload SHALL drop the local bytes and never upload them. Queued bytes SHALL be cleared at sign-out.

#### Scenario: Several files offline
- **WHEN** a user attaches three files offline and the device comes back online
- **THEN** the three metadata operations sync in one batch, then the files upload one after another in the order they were added, each turning from uploading to available on every device

#### Scenario: Removed before upload
- **WHEN** a user attaches a file offline, then removes it before syncing
- **THEN** the removal syncs with the creation, no bytes are ever uploaded, and the file is dropped from the device

#### Scenario: Creation rejected
- **WHEN** the server rejects an attachment's operations (for example `forbidden` after the user lost access to the task)
- **THEN** the device drops the attachment and its bytes and shows the rejection notice

### Requirement: Attachments in the task detail
The task detail SHALL offer Attach in its header menu and in the Add menu (file picker or link), accept paste and drag-and-drop anywhere on the panel, and SHALL show an Attachments list only when the task has attachments, each with name, type, size, state (uploading, available, waiting, missing) and, for images, a thumbnail, with actions to open, download, rename and remove. The drop zone SHALL appear while a file is dragged over the panel, not at rest.

#### Scenario: Keyboard add and open
- **WHEN** the user opens the Add menu, activates Attach file, picks a file and later activates the file
- **THEN** the attachment is created and queued, and the available file opens in a new tab or is downloaded, without a mouse

#### Scenario: Paste a screenshot
- **WHEN** the user pastes an image from the clipboard while the task detail has focus
- **THEN** an attachment named with the date and `.png` is created

#### Scenario: No attachments at rest
- **WHEN** a task without attachments is opened
- **THEN** no Attachments heading, buttons or drop hint are rendered, and dragging a file over the panel shows the drop zone

### Requirement: Attachment count, keyboard reach and offline opening
Task rows SHALL show a paperclip with the count. Everything SHALL be keyboard reachable and render from local data; opening a file needs a connection unless the bytes are on the device.

#### Scenario: Offline open
- **WHEN** the device is offline and the user activates an attachment whose bytes are not on the device
- **THEN** the row states that a connection is needed and nothing else changes

#### Scenario: Count on rows
- **WHEN** a task has two attachments
- **THEN** its row shows a paperclip with the number two

### Requirement: Removal and retention
Removing an attachment SHALL set its removal time as an operation, hide it everywhere, offer undo in the app, and free the account's quota. The file SHALL stay until the server's retention job purges the attachment (metadata and file) after the Trash retention period, or until its task is purged. Removal converges by last-writer-wins; an undo that arrives before the purge restores the file.

#### Scenario: Undo on another device
- **WHEN** a user removes an attachment on a phone and restores it from the laptop's history the next day
- **THEN** the attachment and its file are back on every device

#### Scenario: Purged after retention
- **WHEN** an attachment has been removed for longer than the Trash retention period
- **THEN** the retention job purges its metadata with a marker, deletes its file, and devices drop it on their next sync

### Requirement: Orphan files are swept
A file with no attachment row in any scope, older than seven days, SHALL be deleted by the server's retention job, so interrupted creations and files left behind by a restore of an older database do not accumulate. The sweep SHALL run in one process at a time with the other background jobs.

#### Scenario: File without metadata
- **WHEN** a file sits in the store for eight days with no attachment naming it
- **THEN** the next retention run deletes it and logs the count

#### Scenario: Recent file is kept
- **WHEN** a restore brought back a database that lacks a file's row and devices are still re-seeding
- **THEN** the file is kept for seven days, during which the re-seeded row claims it again

### Requirement: Assistants see metadata only
Server-side assistants (the MCP endpoint and the in-app assistant) SHALL see an attachment's name, type, size, link and upload state as untrusted data and SHALL have no way to read file bytes. For encrypted accounts the name, type and link SHALL appear as the encryption placeholder.

#### Scenario: Assistant reads a task
- **WHEN** an assistant asks for a task with a PDF attached
- **THEN** the result lists the PDF's name, type and size inside an untrusted-text field and offers no content or URL to it

#### Scenario: Encrypted account
- **WHEN** an assistant asks for a task of an encrypted account with an attachment
- **THEN** the attachment appears with the placeholder for its name and type and its size

### Requirement: Embedded attachments
An image attachment of a task MAY be embedded in that task's notes or in a comment of the task, and an image attachment of a standalone note MAY be embedded in that note, by reference to its id; the reference carries no bytes and does not change the attachment's quota, permissions or lifecycle. Removing an attachment that a note on this device embeds SHALL ask for confirmation naming the note; after removal, references render as "Removed image". An embed SHALL only ever name an attachment of the same task or the same standalone note; a reference to another parent's attachment or an unknown id SHALL render as "Removed image" and SHALL load nothing. An embedded image SHALL be shown at its own size, at most as wide as the text it sits in, with its height following its aspect ratio: it SHALL NOT be held to a fixed height, cropped or stretched, whether it is portrait, landscape or square.

#### Scenario: Remove an embedded image
- **WHEN** the user removes an attachment that the task's notes embed
- **THEN** a confirmation names the notes, and after confirming the attachment is removed and the note shows "Removed image" in its place

#### Scenario: Reference to another task's file
- **WHEN** a comment body contains `![x](attachment:<id of a file on another task>)`
- **THEN** the app renders "Removed image" and requests nothing for that id

#### Scenario: Image from another note
- **WHEN** the text of the standalone note "Recipes" contains `![x](attachment:<id of a file on the note "Trip">)`
- **THEN** the app renders "Removed image" and requests nothing for that id

#### Scenario: Bytes stay where they are
- **WHEN** a 3 MB photo is embedded in a note
- **THEN** the note's document grows by the reference only, the quota is unchanged, and the bytes are still served solely by the attachment content route

#### Scenario: A phone screenshot keeps its shape
- **WHEN** a 1170 × 2532 px screenshot is embedded in a task's notes whose text is narrower than 1170 px
- **THEN** it shows as wide as the text and as tall as its proportions make it, not shrunk to a short box with empty space beside it

### Requirement: Attachments on standalone notes
Anyone who may read a standalone note SHALL be able to attach to it, viewers of its project included; only the author SHALL rename; the author, the project's admins and owner, and for a personal note its author SHALL be able to remove. The server SHALL check these rules per operation at receipt. The per-file limit, the account quota, the upload rate limit, the offline queue and upload order, download, safe serving, removal and retention and the orphan sweep SHALL apply to note attachments exactly as to task attachments. Deleting a note SHALL hide its attachments; restoring it from the Trash SHALL show them again; purging it SHALL purge them. Below a standalone note's text the app SHALL show an Attachments list only while the note has attachments, with the rows and actions of the task detail's list, and SHALL offer Attach in the note's menu and accept paste and drop on the note. Everything SHALL be keyboard reachable and render from local data offline.

#### Scenario: Viewer attaches to a shared note
- **WHEN** a viewer of the shared project "Renovation" attaches a photo to one of its notes
- **THEN** the attachment is accepted and every member sees it under the note after sync

#### Scenario: Rename by someone else
- **WHEN** an editor submits a new name for an attachment another member added to a note
- **THEN** the operation is rejected with reason `forbidden` and the name is unchanged everywhere

#### Scenario: No attachments at rest
- **WHEN** a standalone note without attachments is opened
- **THEN** no Attachments heading, button or drop hint is shown, and dragging a file over the note shows the drop zone

#### Scenario: Note in the Trash
- **WHEN** a note with two attachments is moved to the Trash and later restored
- **THEN** the attachments are hidden while it is in the Trash, the quota still counts them, and they are listed again after the restore on every device

### Requirement: Attachments move with their note
A note moved into a project of another sharing scope SHALL be copied with its live attachments: the copy batch SHALL create new attachment rows on the copy that name the same stored file (same digest, size and type), upload nothing, and remove the original's rows with the original. An encrypted file SHALL NOT be copied into a shared project, whose members could not read it; it SHALL stay with the original in the Trash. The server SHALL accept a row that names another attachment's stored file only from an author who can see that attachment, for a file of its own with the same digest, and SHALL count a shared file once in its author's quota. Turning a note into a task SHALL move its live attachments to the new task, and moving a task's note into a new note SHALL move the attachments that note embeds to the new note, each in the conversion's one batch with its embeds rewritten to the new ids, undone by its one Undo. A stored file SHALL be deleted only when no attachment row names it any longer. Offline, these are local batches; refusals revert on the device and every device converges on the server's result.

#### Scenario: Move to a shared project
- **WHEN** the user moves a personal note with an embedded 3 MB photo into a project shared with Anna
- **THEN** Anna sees the copy with the photo, no bytes are uploaded again, and the personal note and its rows are gone

#### Scenario: Turn into task
- **WHEN** the user turns the note "Boiler manual" with one PDF and one embedded image into a task
- **THEN** the task lists both attachments, its note shows the image, and Undo brings the note back with both

#### Scenario: Encrypted file stays
- **WHEN** an encrypted account moves a personal note with an encrypted PDF into a project shared with Anna
- **THEN** the copy in the shared project has no attachment, and the original note with its PDF is in the Trash

#### Scenario: Someone else's file
- **WHEN** a device submits an attachment that names, as its stored file, an attachment of a project its author is not a member of
- **THEN** the operation is rejected with reason `forbidden` and nothing is stored

#### Scenario: Original purged
- **WHEN** the original rows of a copied note are purged after the Trash retention period
- **THEN** the copy's attachments still download

### Requirement: Note attachments in the API
`GET /api/v1/notes/{id}/attachments` SHALL list a note's non-removed attachments in creation order with their upload state, and `POST /api/v1/notes/{id}/attachments` SHALL create one in one request (a multipart `file` part, or a JSON link `{name?, url}`), writing the metadata as the caller with device `server`, with the limits, permissions and `Idempotency-Key` of the task route. Both SHALL be registered as signed-in routes; `read` and `agent` tokens SHALL be refused on the write; the rename, remove, upload and content routes SHALL serve note attachments unchanged. On a demo instance the create route SHALL be refused as the task route is.

#### Scenario: Script attaches a file to a note
- **WHEN** a script posts a 2 MB PDF to a note it can read with a `full` token
- **THEN** the response is 201 with the attachment's id, name, type, size, digest and `uploaded_at`, and devices receive it on their next sync

#### Scenario: Anonymous request
- **WHEN** a request without credentials calls either route
- **THEN** the response is 401 `unauthorized`

#### Scenario: Read token
- **WHEN** a `read` or `agent` token posts to the create route
- **THEN** the response is 403 `insufficient_scope` and nothing is stored

#### Scenario: Unreadable note
- **WHEN** an authenticated user posts to a note of a project they are not a member of, or to an id that does not exist
- **THEN** the response is 404 `not_found` and nothing is stored

### Requirement: Duplicating a task keeps its links
Duplicating a task (its Duplicate action, Shift+D or the row menu) SHALL give the copy and each copied subtask the live link attachments of the task they copy, with the same address and name, in the order they were added, written in the same undoable change as the copy, offline too. File attachments and attachments of comments SHALL NOT be copied: their bytes stay with the original. The links SHALL converge as any new attachment does.

#### Scenario: A workflow with links
- **WHEN** "Month end" has the link "Sheet" and its subtask "Invoices" has a link to a folder, and the user duplicates "Month end"
- **THEN** the copy has "Sheet" and the copy of "Invoices" has the folder link, and Undo removes the copies with their links

#### Scenario: A file stays behind
- **WHEN** the task also has an uploaded PDF and the user duplicates it
- **THEN** the copy has the links and no PDF
