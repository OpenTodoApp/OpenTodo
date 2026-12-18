# request-forms Specification

## Purpose
Lets a service desk take requests from people without an account through a public form with its own look, and confirm a requester's email before a request exists.

## Requirements

### Requirement: Forms
A desk SHALL have up to 20 forms, a synced entity `form` in the desk's sharing scope, written as operations offline first and converging per field by last-writer-wins. A form SHALL have a name, up to 20 fields (each with a key, a target among title, description, priority, due, deadline and the desk's custom fields, a label, optional help text and required or optional), the fixed requester name and email, an attachments choice, a confirmation text, an optional redirect URL (http or https), the origins allowed to embed it, an email confirmation choice, and presets (labels, section, assignee, priority, billable). Every form SHALL have a title field. A field's key SHALL NOT be `name`, `email`, `website` or `stamp`, which the form route reads itself. The desk's owner, admins and editors SHALL edit forms in the desk's settings, with a live preview, except the redirect URL, the allowed origins, the presets and the attachments choice, which only the owner and admins SHALL write, as they publish the link; viewers SHALL see forms read-only.

#### Scenario: Built offline
- **WHEN** an admin adds a form "Hardware problem" with a required choice field "Device" while offline
- **THEN** the form is in the desk on every member's device after the admin's device syncs

#### Scenario: Editor can't repoint a published form
- **WHEN** an editor of the desk changes a form's redirect URL, allowed origins, presets or attachments choice
- **THEN** the change is rejected, and the form keeps sending visitors and requests where its owner or admin set, and takes files only if they allowed it

#### Scenario: Reserved key
- **WHEN** a form gets a field with the key `website`
- **THEN** the form is rejected as invalid

### Requirement: Publishing a form
The desk's owner and admins SHALL create a form link through `POST /api/v1/forms/{id}/link`, shown once, and revoke it through `DELETE /api/v1/forms/{id}/link`; a revoked or deleted form SHALL stop answering at once. `/f/<token>` SHALL serve the form page without sign-in, not indexed, with no referrer, at 360 px without horizontal scrolling, fully by keyboard, in light and dark and in the visitor's browser language among the app's languages. `/f/<token>?embed=1` SHALL serve it without chrome and SHALL be embeddable only by the form's allowed origins (`frame-ancestors`). The share dialog SHALL offer the link, the embed snippet and a QR code drawn on the device. Query parameters named by a field's key SHALL prefill that field.

#### Scenario: Embedded on the team's website
- **WHEN** a form allows `https://example.ch` and that site embeds `/f/<token>?embed=1`
- **THEN** the form shows inside the site, and any other site embedding it gets a blocked frame

#### Scenario: Prefilled from a sticker
- **WHEN** a visitor opens `/f/<token>?device=PR-204`
- **THEN** the field "Device" reads PR-204 and stays editable

#### Scenario: Embedding refused
- **WHEN** a form's allowed origins hold "https://evil.example; script-src *" or a path, a wildcard or a keyword
- **THEN** that entry is left out of `frame-ancestors`, and a form with no usable origin can't be framed at all

#### Scenario: Revoked
- **WHEN** an admin revokes the link and a visitor reloads the form
- **THEN** the page says the form is no longer available

#### Scenario: Unauthenticated
- **WHEN** a request without a session or token calls `POST /api/v1/forms/{id}/link`
- **THEN** the answer is 401 and no link exists

#### Scenario: Not an admin
- **WHEN** an editor of the desk calls `POST /api/v1/forms/{id}/link`
- **THEN** the answer is 403 and no link exists

### Requirement: Submitting a request
`POST /api/v1/forms/{token}/submit` SHALL need no authentication. It SHALL validate the fields against the form, and the requester's name as 1 to 40 characters on one line (what a reply on the request page carries), and answer 400 naming a missing or invalid field. It SHALL accept at most 3 attachments of at most 10 MB each (PDF, images other than SVG, office documents). On success it SHALL create the task in the desk through the same path as an API write, as operations authored by the form's creator with device `form:<form-id>`, server time, `origin` `{kind: "form"}`, the `requester`, `request_status` `new`, the form's presets and the attachments, and SHALL publish its request page. Without email confirmation nobody proved the typed address, so the page's link SHALL be shown to the visitor once and nothing SHALL ever be mailed to that address; with it, the request's emails SHALL go to the confirmed address. A multipart submission SHALL carry at most the form's fields, its files and 10 more parts, its values before its files. A stored file name SHALL keep no control, format or bidirectional characters. Members' devices receive it on their next sync. `form:` device ids SHALL be reserved like `public:` ones.

#### Scenario: Submitted
- **WHEN** a visitor submits "Printer shows error E04" with their name and email
- **THEN** the desk holds a new request with that title, requester and status `new`, and the visitor sees the confirmation text

#### Scenario: Without confirmation nothing is mailed
- **WHEN** a visitor submits a form without email confirmation on a server with outgoing email
- **THEN** the visitor sees the request page's link once, and no message goes to the address they typed, then or when the team replies

#### Scenario: Missing title
- **WHEN** a submission has no title
- **THEN** the answer is 400 naming the title and nothing is created

#### Scenario: Files
- **WHEN** a visitor attaches a photo and a PDF to a form that takes files
- **THEN** the request carries both as attachments of the types the allow-list names, counted to the link creator's quota

#### Scenario: Disguised file
- **WHEN** a visitor attaches an SVG, a fourth file, a file over 10 MB, or an HTML page named photo.png
- **THEN** the answer is 400 (413 for the size) naming the attachments, and no request and no file are left

### Requirement: Abuse protection
Submissions SHALL be limited to 10 per hour per IP address and form, and to the form's daily cap (default 200), which SHALL count only the requests the form created, never refused, expired or bot submissions, and SHALL hold when submissions arrive at the same time: each SHALL reserve its place under the cap before it is checked and give it back when it creates nothing. The limit per link SHALL be far above the limit per address, so one address can't make a form unavailable to others. A submission with the honeypot field filled, or sent less than 3 seconds after the page was served (a signed load time), SHALL be answered like a success and create nothing. With email confirmation on, a submission SHALL be kept for 24 hours and create the request only when the link mailed to the requester is opened; nothing SHALL be created for a confirmation that never comes. The files of unconfirmed submissions SHALL count against their own budget of 60 MB per form and 200 MB across the link creator's forms, never the creator's attachment quota, and join that quota when confirmed; over the budget a submission with files SHALL be refused while one without files still goes through. One client address SHALL cause at most 5 confirmation messages an hour across all forms. A submission's files SHALL NOT be read before its stamp, honeypot and minimum fill time are checked and the form's daily cap has room, and at most 8 submissions SHALL stream files at once on a server. An address that used up its sign-in attempts SHALL NOT have a confirmation secret tried, so a right guess teaches it nothing. No third-party service SHALL be called.

#### Scenario: Strangers can't fill the owner's quota
- **WHEN** strangers submit files to a form with email confirmation and never confirm
- **THEN** the desk owner's own uploads and confirmed requests keep their whole quota, and once the form's budget for unconfirmed files is full, further submissions with files are refused until the unconfirmed ones expire

#### Scenario: Bot
- **WHEN** a script submits the form with the hidden field filled
- **THEN** it sees the success page and no request exists

#### Scenario: Confirmation required
- **WHEN** a form needs email confirmation and a visitor submits it
- **THEN** no request exists until the visitor opens the link in the email, and then exactly one exists

#### Scenario: Confirmation replayed or late
- **WHEN** a confirmation link is opened a second time, or after 24 hours
- **THEN** nothing is created and the page says the link expired or was already used

#### Scenario: One address floods the form
- **WHEN** one address loads a form until it is rate limited
- **THEN** a visitor from another address still opens and submits the form

#### Scenario: Forged submissions don't use up the day
- **WHEN** a script sends 300 submissions with a forged load time from many addresses
- **THEN** each is refused, and the form still takes its daily cap of real requests

#### Scenario: Sent at once near the cap
- **WHEN** 100 submissions arrive at the same moment and the form has 20 requests left for the day
- **THEN** exactly 20 requests are created and the other 80 are refused as rate limited

#### Scenario: A few addresses send confirmations
- **WHEN** one address submits six forms with email confirmation within an hour, each with another address
- **THEN** five confirmations are sent and the sixth submission is refused as rate limited, while visitors from other addresses still get theirs

#### Scenario: Files of a stale form
- **WHEN** a visitor sends a submission with a large file and a stamp from yesterday
- **THEN** the answer says the form is out of date, and the file is not read or stored

#### Scenario: A disguised file name
- **WHEN** a visitor attaches a PDF named with a right-to-left override so that it reads as an image
- **THEN** the stored name has no override and reads as what it is

### Requirement: Confirming a submission
`POST /api/v1/forms/confirm` `{secret}` SHALL need no authentication and SHALL find the form from the confirmation's secret: the confirmation names its form link by id, and that link SHALL still be active and usable (the use-time checks of a form link), or the answer SHALL be 404 `form_invalid`. The mailed link SHALL be `/f/confirm#<secret>` and carry nothing the visitor sent. The confirmation page SHALL post the secret only when the visitor presses its confirm button, never when the page loads, so a mail client's link scanner, one that runs scripts included, confirms nothing. Unknown secrets SHALL count against the address's sign-in limit, checked before any secret is tried.

#### Scenario: A link scanner opens the confirmation
- **WHEN** a mail provider's scanner opens the confirmation link and runs the page's script
- **THEN** no request is created and no `request_received` message is sent until a person presses the confirm button

#### Scenario: Link revoked before the confirmation
- **WHEN** the desk revokes a form's link and a visitor then confirms a submission made through it
- **THEN** the answer is 404 `form_invalid` and no request is created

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
