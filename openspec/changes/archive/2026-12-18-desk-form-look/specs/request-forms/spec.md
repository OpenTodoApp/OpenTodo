## ADDED Requirements

### Requirement: A form's look
A form SHALL have an optional look: a logo (a PNG or JPEG picture of at most 1 MB and 4,096 pixels on a side, stored re-encoded as PNG of at most 512 pixels), a name beside it (at most 60 characters on one line), an introduction (plain text of at most 500 characters) and a colour. Only the desk's owner and admins SHALL write them; editors and viewers SHALL see them read-only. The look is part of the synced `form` entity, written offline first and converging per field by last-writer-wins; the logo's bytes reach the server with the upload, which needs a connection. `/f/<token>` SHALL show the logo and the name above the form's name, the introduction under it, and the colour on the Send button, links and focus, readable in light and dark; embedded, it SHALL leave out the logo and the name. A form without a look SHALL look as before. `PUT /api/v1/forms/{id}/logo` and `DELETE /api/v1/forms/{id}/logo` SHALL need a session or a full token; `GET /api/v1/forms/{token}/logo` SHALL need none and SHALL answer only while the link is live.

#### Scenario: Look set offline
- **WHEN** an admin writes an introduction and picks a colour for a form while offline
- **THEN** visitors of the form's link see them once the admin's device has synced, and every member's builder shows them

#### Scenario: Logo on the page
- **WHEN** an admin uploads a PNG logo and a visitor opens the form's link
- **THEN** the page shows the logo and the name beside it above the form's name, and the picture is served as `image/png` with `nosniff`

#### Scenario: Embedded
- **WHEN** a site embeds `/f/<token>?embed=1` of a form with a logo
- **THEN** the frame shows the form's name, the introduction and the form, without logo or name

#### Scenario: Not a picture
- **WHEN** an admin uploads an SVG, or a file named `.png` that is not a PNG
- **THEN** the answer is 400 and the form keeps its logo

#### Scenario: Editor
- **WHEN** an editor of the desk changes a form's introduction or uploads a logo
- **THEN** the change is rejected (403 for the upload) and the form keeps its look

#### Scenario: Unauthenticated upload
- **WHEN** a request without a session or token calls `PUT /api/v1/forms/{id}/logo`
- **THEN** the answer is 401 and the form keeps its look

#### Scenario: Revoked link
- **WHEN** a form's link is revoked and someone requests `/api/v1/forms/{token}/logo`
- **THEN** the answer is 404
