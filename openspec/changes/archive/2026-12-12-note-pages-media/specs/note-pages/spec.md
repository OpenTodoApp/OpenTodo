## MODIFIED Requirements

### Requirement: What a note page shows
`GET /api/v1/pages/{secret}` SHALL need no authentication and no cookie, and for a note page SHALL answer `kind: "note"` with the note's title, its Markdown text, the time its text last changed, its live attachments (images on the inline allow-list and audio recordings served inline, marked `image` or `audio`, and every other file as a download through `GET /api/v1/pages/{secret}/files/{fileId}`; `?download=1` always downloads) and the server time. Links to notes, tasks and projects in the text SHALL be served as their text with the target removed. It SHALL serve no labels, project, author email, account ids, Linked references or other item. It reads the server's materialised state, so a guest sees the note as last synced.

#### Scenario: Live page
- **WHEN** a guest requests the route for an unencrypted note with an embedded photo
- **THEN** the response is 200 with `kind: "note"`, the title, the text, the photo listed, `serverTime`, and no `Set-Cookie` header

#### Scenario: Voice note
- **WHEN** a guest requests the route for a note with an embedded recording of type `audio/webm`
- **THEN** the recording is listed with `audio: true` and its file route answers it inline as `audio/webm`

#### Scenario: Link to another note
- **WHEN** the note's text holds `[Door code](?note=<id>)`
- **THEN** the page's text reads "Door code" as plain text and the response contains no id of that note

#### Scenario: Edited after publishing
- **WHEN** the author edits the note offline, reconnects, and the guest reloads
- **THEN** the guest sees the new text once the device has synced

#### Scenario: Invalid page
- **WHEN** the secret is unknown, revoked or expired
- **THEN** the response is 404 `page_invalid` with the same shape as for task pages

### Requirement: The note page
Opening `/n/<secret>` SHALL show, without sign-in, a page built for reading: the title as the heading, when it last changed in plain words, the text formatted with its checklists shown but not tickable, the images in place, embedded recordings as players that load only when played, and the files as downloads, and a notice that anyone with the link can read it. It SHALL keep no local copy, refresh every 60 seconds while visible, say when the server cannot be reached or the page is no longer available, and be usable at 360 px without horizontal scrolling, entirely by keyboard, announced to screen readers, in light and dark following the system and in the guest's browser language among the app's languages. Its responses SHALL carry the headers of `task-pages` "Task pages are private and not indexed" and SHALL load nothing from another host.

#### Scenario: Phone
- **WHEN** a guest opens a note page with a wide photo on a 360 px phone
- **THEN** the title, notice, text and photo fit the width without horizontal scrolling

#### Scenario: Headers
- **WHEN** a client requests `/n/<secret>` or its API route
- **THEN** both responses carry `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, and no `Set-Cookie`

#### Scenario: Offline guest
- **WHEN** the guest's device loses its connection
- **THEN** the page keeps the last content, says it could not refresh, and retries when the network returns
